import { Module } from '@nestjs/common';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { AppController } from './app.controller';
import { SERVICES_CONFIG, SERVICES } from '@my/common';
import { OrderItem } from './entities/orderItems.entity';
import { ProcessedEvent } from './entities/processed-event.entity';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { OutboxModule } from './outbox/outbox.module';
import { OutboxEvent } from './outbox/outbox.entity';
import { IdempotentConsumer } from './idempotent-consumer.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    OutboxModule,
    TypeOrmModule.forFeature([Order, OrderItem, OutboxEvent, ProcessedEvent]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('POSTGRES_HOST'),
        port: config.get<number>('POSTGRES_PORT'),
        username: config.get<string>('POSTGRES_USER'),
        password: config.get<string>('POSTGRES_PASSWORD'),
        database: config.get<string>('POSTGRES_DB'),
        synchronize: process.env.NODE_ENV === 'development',
        autoLoadEntities: process.env.NODE_ENV === 'development',
        entities: [__dirname + '/**/entities/*.entity.ts'],
        logging: process.env.NODE_ENV === 'development',
        cache: { duration: 1000 },
      }),
    }),
    // ─── F-03: NestJS ClientKafka Configuration ───────────────────────────────
    // The KAFKA client is registered as a ClientKafka transport.
    // registerAsync is used so we can call client.subscribeToResponseOf() in
    // onModuleInit — required for any request/reply Kafka patterns.
    ClientsModule.register([
      {
        name: SERVICES.KAFKA.name,
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'orders-producer',
            brokers: [`${SERVICES.KAFKA.host}:${SERVICES.KAFKA.port}`],
          },
          producer: {
            allowAutoTopicCreation: true,
          },
        },
      },
      // TCP client for synchronous product lookup (stays HTTP/TCP)
      { ...SERVICES_CONFIG('PRODUCTS'), transport: Transport.TCP },
    ]),
  ],
  controllers: [AppController],
  providers: [AppService, IdempotentConsumer],
  exports: [IdempotentConsumer],
})
export class AppModule {}
