import { SERVICES, WinstonLoggerService, AllExceptionsFilter, RpcCorrelationInterceptor } from '@my/common';
import { AppModule } from './app.module';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new WinstonLoggerService('orders-microservice'),
  });

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new RpcCorrelationInterceptor());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: {
      host: '0.0.0.0',
      port: SERVICES.ORDERS.port,
    },
  });

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: 'orders-consumer',
        brokers: [`${SERVICES.KAFKA.host}:${SERVICES.KAFKA.port}`],
      },
      consumer: {
        groupId: 'orders-consumer',
        allowAutoTopicCreation: true,
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(3045);
  console.log(`Orders microservice is running on TCP port ${SERVICES.ORDERS.port} and listening to Kafka events`);
}
bootstrap();
