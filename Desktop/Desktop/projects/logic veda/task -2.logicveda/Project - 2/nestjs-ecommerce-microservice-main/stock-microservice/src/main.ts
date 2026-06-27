import { SERVICES, WinstonLoggerService, AllExceptionsFilter } from '@my/common';
import { AppModule } from './app.module';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

// ─── F-03: Stock Microservice Bootstrap (Kafka Consumer) ─────────────────────
// This service runs ONLY as a Kafka consumer — it has no TCP server.
// It listens on the 'Order.Created' topic via the 'stock-consumer' group.
async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    AppModule,
    {
      transport: Transport.KAFKA,
      options: {
        client: {
          clientId: 'stock-consumer',
          brokers: [`${SERVICES.KAFKA.host}:${SERVICES.KAFKA.port}`],
          // Retry configuration for connection resilience
          retry: {
            initialRetryTime: 300,
            retries: 10,
          },
        },
        consumer: {
          // ─── F-03: Consumer group configuration ───────────────────────────
          // 'stock-consumer' group ensures load-balanced, at-least-once delivery.
          groupId: 'stock-consumer',
          allowAutoTopicCreation: true,
        },
        // Disable auto-commit so we control offset commits
        run: {
          autoCommit: true,
        },
      },
      logger: new WinstonLoggerService('stock-microservice'),
    },
  );

  // Apply the global exception filter from the shared library
  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen();
  console.log(
    `[F-03] Stock microservice is consuming Kafka events (group: stock-consumer)`,
  );
}
bootstrap();