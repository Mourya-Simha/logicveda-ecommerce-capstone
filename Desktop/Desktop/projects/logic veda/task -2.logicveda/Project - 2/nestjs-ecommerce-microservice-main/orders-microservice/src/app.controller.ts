import { AppService } from './app.service';
import { IdempotentConsumer } from './idempotent-consumer.service';
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException, EventPattern, Transport } from '@nestjs/microservices';
import { CreateOrderDto, UpdateOrderDto, OrderPatterns, UserRole, STOCK_KAFKA_EVENTS, StockReservedEvent, StockReservationFailedEvent } from '@my/common';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly idempotentConsumer: IdempotentConsumer,
  ) {}

  @MessagePattern({ cmd: OrderPatterns.FindAll }, Transport.TCP)
  findAll() {
    return this.appService.findAll();
  }

  @MessagePattern({ cmd: OrderPatterns.FindOne }, Transport.TCP)
  async findOne(
    @Payload() payload: { id: number; user: { id: number; role: UserRole } },
  ) {
    const order = await this.appService.findOne(payload.id);
    if (!order)
      throw new RpcException({
        code: 404,
        message: `Order with id ${payload.id} not found`,
      });

    if (
      payload.user.role === UserRole.USER &&
      order.userId !== payload.user.id
    ) {
      throw new RpcException({
        code: 403,
        message: `Order with id ${payload.id} not found for this user`,
      });
    }

    return order;
  }

  @MessagePattern({ cmd: OrderPatterns.Create }, Transport.TCP)
  create(@Payload() createOrderDto: CreateOrderDto) {
    return this.appService.create(createOrderDto);
  }

  @MessagePattern({ cmd: OrderPatterns.Update }, Transport.TCP)
  async update(@Payload() payload: { id: number; order: UpdateOrderDto }) {
    const existingOrder = await this.appService.findOne(payload.id);
    if (!existingOrder)
      throw new RpcException({
        code: 404,
        message: `Order with id ${payload.id} not found`,
      });

    return this.appService.update(payload.id, payload.order);
  }

  @MessagePattern({ cmd: OrderPatterns.Delete }, Transport.TCP)
  async delete(@Payload() payload: { id: number }) {
    const order = await this.appService.findOne(payload.id);
    if (!order)
      throw new RpcException({
        code: 404,
        message: `Order with id ${payload.id} not found`,
      });

    return this.appService.remove(payload.id);
  }

  @EventPattern(STOCK_KAFKA_EVENTS.STOCK_RESERVED, Transport.KAFKA)
  async handleStockReserved(
    @Payload() message: { value: StockReservedEvent },
  ) {
    const event = typeof message === 'object' && message !== null && 'value' in message
      ? message.value
      : (message as unknown as StockReservedEvent);
      
    // Enforce idempotency using stock_reserved_${orderId} compound key
    const idempotencyKey = `stock_reserved_${event.orderId}`;
    await this.idempotentConsumer.consume(idempotencyKey, async () => {
      await this.appService.confirmOrder(event.orderId);
    });
  }

  @EventPattern(STOCK_KAFKA_EVENTS.STOCK_RESERVATION_FAILED, Transport.KAFKA)
  async handleStockReservationFailed(
    @Payload() message: { value: StockReservationFailedEvent },
  ) {
    const event = typeof message === 'object' && message !== null && 'value' in message
      ? message.value
      : (message as unknown as StockReservationFailedEvent);

    // Enforce idempotency using stock_failed_${orderId} compound key
    const idempotencyKey = `stock_failed_${event.orderId}`;
    await this.idempotentConsumer.consume(idempotencyKey, async () => {
      await this.appService.cancelOrder(event.orderId, event.reason);
    });
  }
}
