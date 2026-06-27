import { lastValueFrom } from 'rxjs';
import { Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OrderItem } from './entities/orderItems.entity';
import { ClientKafka, ClientProxy, RpcException } from '@nestjs/microservices';
import { OutboxEvent } from './outbox/outbox.entity';
import {
  CreateOrderDto,
  UpdateOrderDto,
  OrderItemDto,
  SERVICES,
  ORDER_KAFKA_EVENTS,
  OrderCreatedEvent,
  ProductPatterns,
} from '@my/common';

// ─── F-03: NestJS ClientKafka Configuration ─────────────────────────────────
// The OrdersService injects the Kafka client (ClientKafka) and connects it in
// onModuleInit. For fire-and-forget `emit()` calls (which is what Sagas use),
// no subscribeToResponseOf() is needed — only `send()` (request/reply) needs it.
@Injectable()
export class AppService implements OnModuleInit {
  private readonly logger = new Logger(AppService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,

    // ClientKafka is the NestJS abstraction over kafkajs for microservice clients
    @Inject(SERVICES.KAFKA.name) private readonly kafkaClient: ClientKafka,

    @Inject(SERVICES.PRODUCTS.name)
    private readonly productsMicroservice: ClientProxy,
  ) {}

  // ─── F-03: Required lifecycle hook ─────────────────────────────────────────
  // ClientKafka must connect before the first message is emitted.
  // onModuleInit is the correct NestJS hook for this.
  async onModuleInit() {
    await this.kafkaClient.connect();
    this.logger.log('Orders Kafka producer connected');
  }

  findAll(): Promise<Order[]> {
    return this.orderRepository.find({
      relations: ['orderItems'],
    });
  }

  async findOne(id: number): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: ['orderItems'],
    });

    if (!order)
      throw new RpcException({
        code: 404,
        message: `Order with id ${id} not found`,
      });

    return order;
  }

  // ─── F-04: Saga Pattern — Step 1 ────────────────────────────────────────────
  // create() persists the order first, then publishes ORDER_CREATED event.
  // The stock-microservice listens on this topic, reserves stock, and publishes
  // STOCK_RESERVED (or STOCK_RESERVATION_FAILED) to continue the saga.
  async create(createOrderDto: CreateOrderDto): Promise<Order> {
    // Synchronous product validation via TCP (stays synchronous — products must exist)
    const productIds = createOrderDto.orderItems.map((item) => item.productId);
    const products: any = await lastValueFrom(
      this.productsMicroservice.send(
        { cmd: ProductPatterns.FindMany },
        { ids: productIds },
      ),
    );

    if (products.length !== createOrderDto.orderItems.length) {
      throw new RpcException({
        code: 404,
        message: 'One or more products not found',
      });
    }

    // Create product lookup map to retrieve true unit prices from the database
    const productMap = new Map<any, any>(products.map((p: any) => [p.id, p]));

    let authoritativeTotalPrice = 0;
    const orderItems = createOrderDto.orderItems.map((item) => {
      const product: any = productMap.get(item.productId);
      if (!product) {
        throw new RpcException({
          code: 404,
          message: `Product with id ${item.productId} not found`,
        });
      }

      const authoritativePrice = Number(product.price);
      const calculatedItemTotal = authoritativePrice * item.quantity;
      authoritativeTotalPrice += calculatedItemTotal;

      return this.orderItemRepository.create({
        productId: item.productId,
        price: authoritativePrice, // authoritative unit price
        totalPrice: Number(calculatedItemTotal.toFixed(2)),
        quantity: item.quantity,
      });
    });

    const newOrder = this.orderRepository.create({
      totalPrice: Number(authoritativeTotalPrice.toFixed(2)),
      userId: createOrderDto.userId,
      orderItems,
      status: 'PENDING',
    });

    const savedOrder = await this.orderRepository.manager.transaction(async (transactionalEntityManager) => {
      const saved = await transactionalEntityManager.save(newOrder);

      // Create outbox event entity inside the same transaction
      const orderCreatedEvent: OrderCreatedEvent = {
        orderId: saved.id,
        userId: saved.userId,
        totalPrice: saved.totalPrice,
        items: saved.orderItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          price: item.price,
        })),
      };

      const outboxEvent = transactionalEntityManager.create(OutboxEvent, {
        aggregateType: 'Order',
        aggregateId: String(saved.id),
        eventType: ORDER_KAFKA_EVENTS.ORDER_CREATED,
        payload: orderCreatedEvent,
        status: 'PENDING',
      });

      await transactionalEntityManager.save(outboxEvent);

      return saved;
    });

    this.logger.log(
      `ORDER_CREATED event persisted to Outbox for orderId=${savedOrder.id}, ` +
        `${savedOrder.orderItems.length} item(s)`,
    );

    return savedOrder;
  }

  async update(id: number, order: UpdateOrderDto) {
    const existingOrder = await this.orderRepository.findOne({ where: { id } });
    if (!existingOrder)
      throw new RpcException({
        code: 404,
        message: `Order with id ${id} not found`,
      });

    if (order.orderItems) {
      const updatedOrderItems = order.orderItems.map((item) => {
        return {
          ...item,
          product: { id: item.productId },
          price: item.unitPrice,
        };
      });

      order.totalPrice = order.orderItems.reduce(
        (total: number, item: OrderItemDto) =>
          total + item.quantity * item.unitPrice,
        0,
      );
      order.orderItems = updatedOrderItems;
    }

    const updatedOrder: Order = {
      ...existingOrder,
      ...Object.fromEntries(
        Object.entries(order).filter(([_, value]) => value !== undefined),
      ),
    };

    return await this.orderRepository.save(updatedOrder);
  }

  async remove(id: number): Promise<Order | null> {
    const existingOrder = await this.orderRepository.findOne({ where: { id } });
    if (!existingOrder)
      throw new RpcException({
        code: 404,
        message: `Order with id ${id} not found`,
      });

    await this.orderRepository.delete(id);
    return existingOrder;
  }

  async confirmOrder(orderId: number): Promise<void> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (order) {
      order.status = 'CONFIRMED';
      await this.orderRepository.save(order);
      this.logger.log(`Order status for orderId=${orderId} updated to CONFIRMED`);
    } else {
      this.logger.error(`Order with id=${orderId} not found for confirmation`);
    }
  }

  async cancelOrder(orderId: number, reason: string): Promise<void> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (order) {
      order.status = 'CANCELLED';
      await this.orderRepository.save(order);
      this.logger.log(`Order status for orderId=${orderId} updated to CANCELLED. Reason: ${reason}`);
    } else {
      this.logger.error(`Order with id=${orderId} not found for cancellation`);
    }
  }
}
