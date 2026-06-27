import { Controller } from '@nestjs/common';
import { AppService } from './app.service';
import { EventPattern, Payload } from '@nestjs/microservices';
import { ORDER_KAFKA_EVENTS, OrderCreatedEvent } from '@my/common';

// ─── F-04: Saga Consumer — Stock Microservice ────────────────────────────────
// This controller listens to Kafka events. The @EventPattern decorator wires
// the topic name to the handler method.
//
// IMPORTANT: When the orders-microservice emits:
//   kafkaClient.emit(ORDER_KAFKA_EVENTS.ORDER_CREATED, { value: event })
//
// The Kafka message has structure: { value: OrderCreatedEvent }
// NestJS KafkaJS deserializes this so @Payload() receives { value: event }.
// We destructure `value` to get the actual OrderCreatedEvent object.
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // ─── F-04: Listens on 'Order.Created' Kafka topic ────────────────────────
  @EventPattern(ORDER_KAFKA_EVENTS.ORDER_CREATED)
  async handleOrderCreatedEvent(
    @Payload() message: { value: OrderCreatedEvent },
  ): Promise<void> {
    // The message.value contains the actual OrderCreatedEvent
    // (NestJS wraps Kafka messages as { key, value, headers, ... })
    const orderCreatedEvent: OrderCreatedEvent =
      typeof message === 'object' && 'value' in message
        ? message.value
        : (message as unknown as OrderCreatedEvent);

    return this.appService.orderCreatedEventHandler(orderCreatedEvent);
  }
}
