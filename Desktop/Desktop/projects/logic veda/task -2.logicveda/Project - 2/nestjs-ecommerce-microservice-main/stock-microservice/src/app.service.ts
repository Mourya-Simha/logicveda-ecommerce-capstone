import { DataSource, Repository } from 'typeorm';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { Product } from './entities/product.entity';
import {
  OrderCreatedEvent,
  SERVICES,
  STOCK_KAFKA_EVENTS,
  StockReservedEvent,
  StockReservationFailedEvent,
} from '@my/common';

// ─── F-04 + F-05: Saga Step 2 + Pessimistic Locking ─────────────────────────
// This service is the heart of the choreography saga:
//
//   [Order Created] → (Kafka: Order.Created) → [Stock Service]
//       ↓  SELECT product FOR UPDATE  (F-05: pessimistic lock)
//       ↓  Decrement stock atomically within a transaction
//       ↓  COMMIT
//   → (Kafka: Stock.Reserved)          → [Next saga participant]
//   OR
//   → (Kafka: Stock.ReservationFailed) → [Compensating transaction]
//
// SELECT FOR UPDATE prevents concurrent sagas from double-spending stock.
// The row is locked for the duration of the transaction; other consumers
// that read the same product row will BLOCK until the lock is released.
@Injectable()
export class AppService implements OnModuleInit {
  private readonly logger = new Logger(AppService.name);

  constructor(
    // ─── F-05: Direct DB access for pessimistic locking ─────────────────────
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    // DataSource gives us manual transaction control for SELECT FOR UPDATE
    @InjectDataSource()
    private readonly dataSource: DataSource,

    // ─── F-03: NestJS ClientKafka producer ──────────────────────────────────
    @Inject(SERVICES.KAFKA.name)
    private readonly kafkaClient: ClientKafka,
  ) {}

  // ─── F-03: Connect Kafka producer on startup ─────────────────────────────
  async onModuleInit() {
    await this.kafkaClient.connect();
    this.logger.log('Stock Kafka producer connected');
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "processed_orders" (
          "orderId" INTEGER PRIMARY KEY,
          "processedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      this.logger.log('Idempotency table processed_orders is ready');
    } catch (err) {
      this.logger.error(`Failed to create processed_orders table: ${err.message}`);
    }
  }

  // ─── F-04 + F-05: Main saga handler ──────────────────────────────────────
  // Called by AppController when an ORDER_CREATED Kafka event is received.
  // Runs inside a single Postgres transaction with pessimistic row locking.
  async orderCreatedEventHandler(
    orderCreatedEvent: OrderCreatedEvent,
  ): Promise<void> {
    const { orderId, userId, items } = orderCreatedEvent;

    this.logger.log(
      `[SAGA] Received ORDER_CREATED for orderId=${orderId}, ` +
        `processing ${items.length} item(s)`,
    );

    // ─── F-05: Pessimistic Locking via explicit transaction ─────────────────
    // We use queryRunner to wrap the entire multi-item stock check and
    // decrement in a single atomic transaction with SELECT … FOR UPDATE.
    // This guarantees that no two concurrent saga instances can both
    // successfully reserve the same stock unit.
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('READ COMMITTED');

    try {
      // ─── Event Idempotency Check ──────────────────────────────────────────
      const alreadyProcessed = await queryRunner.manager.query(
        `SELECT 1 FROM "processed_orders" WHERE "orderId" = $1`,
        [orderId],
      );

      if (alreadyProcessed.length > 0) {
        this.logger.warn(
          `[SAGA] Order id=${orderId} has already been processed. Skipping duplicate event.`,
        );
        await queryRunner.rollbackTransaction();
        return;
      }

      const reservedItems: StockReservedEvent['items'] = [];

      // ─── Deadlock Prevention: Sort items by productId in ascending order ──
      const sortedItems = [...items].sort((a, b) => a.productId - b.productId);

      for (const item of sortedItems) {
        // ─── SELECT FOR UPDATE ───────────────────────────────────────────────
        // The PESSIMISTIC_WRITE lock mode translates directly to:
        //   SELECT * FROM products WHERE id = $1 FOR UPDATE
        // This row is exclusively locked until the transaction COMMIT / ROLLBACK.
        const product = await queryRunner.manager.findOne(Product, {
          where: { id: item.productId, isActive: true },
          lock: { mode: 'pessimistic_write' },
        });

        if (!product) {
          throw new Error(
            `Product id=${item.productId} not found or inactive`,
          );
        }

        if (product.stock < item.quantity) {
          throw new Error(
            `Insufficient stock for product id=${item.productId}: ` +
              `requested=${item.quantity}, available=${product.stock}`,
          );
        }

        // ─── Atomic decrement within locked transaction ─────────────────────
        const stockAfter = product.stock - item.quantity;
        await queryRunner.manager.update(Product, product.id, {
          stock: stockAfter,
        });

        reservedItems.push({
          productId: item.productId,
          quantity: item.quantity,
          reservedStock: stockAfter,
        });

        this.logger.log(
          `[SAGA] Locked & decremented product id=${item.productId}: ` +
            `${product.stock} → ${stockAfter}`,
        );

        // ─── Emit STOCK_WARNING if stock is now critically low ───────────────
        if (stockAfter <= 0) {
          this.kafkaClient.emit(STOCK_KAFKA_EVENTS.STOCK_WARNING, {
            value: { productId: item.productId, remainingStock: stockAfter },
          });
          this.logger.warn(
            `[SAGA] Stock exhausted for product id=${item.productId}`,
          );
        }
      }

      // Record this orderId as processed inside the same transaction
      await queryRunner.manager.query(
        `INSERT INTO "processed_orders" ("orderId") VALUES ($1)`,
        [orderId],
      );

      // All items reserved successfully — commit the transaction
      await queryRunner.commitTransaction();

      // ─── F-04: Publish STOCK_RESERVED event (saga step 2 complete) ─────────
      const stockReservedEvent: StockReservedEvent = {
        orderId,
        userId,
        items: reservedItems,
      };

      this.kafkaClient.emit(STOCK_KAFKA_EVENTS.STOCK_RESERVED, {
        value: stockReservedEvent,
      });

      this.logger.log(
        `[SAGA] STOCK_RESERVED emitted for orderId=${orderId} ✓`,
      );
    } catch (error) {
      // ─── Compensating Transaction: rollback locks + emit failure event ─────
      // The SELECT FOR UPDATE locks are automatically released on ROLLBACK.
      // Stock is NOT decremented — the database remains consistent.
      await queryRunner.rollbackTransaction();

      this.logger.error(
        `[SAGA] Stock reservation FAILED for orderId=${orderId}: ${error.message}`,
      );

      // ─── F-04: Publish STOCK_RESERVATION_FAILED event ───────────────────────
      // The orders-microservice (or a process-manager) can listen to this event
      // to cancel/compensate the order (e.g., set status=CANCELLED).
      const failedEvent: StockReservationFailedEvent = {
        orderId,
        userId,
        reason: error.message,
      };

      this.kafkaClient.emit(STOCK_KAFKA_EVENTS.STOCK_RESERVATION_FAILED, {
        value: failedEvent,
      });
    } finally {
      // Always release the queryRunner connection back to the pool
      await queryRunner.release();
    }
  }
}
