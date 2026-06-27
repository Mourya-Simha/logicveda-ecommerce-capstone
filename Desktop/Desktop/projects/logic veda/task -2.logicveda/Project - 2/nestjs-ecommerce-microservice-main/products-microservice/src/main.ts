import { SERVICES, WinstonLoggerService, AllExceptionsFilter, RpcCorrelationInterceptor } from '@my/common';
import { AppModule } from './app.module';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';

async function bootstrap() {
  // 1. Create the microservice using the custom Winston logger from Phase 4
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.TCP,
    options: {
      host: '0.0.0.0',
      port: SERVICES.PRODUCTS.port,
    },
    logger: new WinstonLoggerService('products-microservice'),
  });

  // 2. Apply the Global Exception Filter from the shared library
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new RpcCorrelationInterceptor());

  // 3. Apply the global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // 4. Start the microservice
  await app.listen();
  console.log(`Products microservice is running on TCP port ${SERVICES.PRODUCTS.port}`);
}
bootstrap();