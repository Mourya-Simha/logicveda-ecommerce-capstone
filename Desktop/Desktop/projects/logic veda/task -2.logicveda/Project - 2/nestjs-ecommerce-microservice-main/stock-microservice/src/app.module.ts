import { Module } from '@nestjs/common';
import { AppService } from './app.service';
import { AppController } from './app.controller';
import { Product } from './entities/product.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SERVICES } from '@my/common';
import { ClientsModule, Transport } from '@nestjs/microservices';

// ─── F-03 / F-05: Stock Module Configuration ─────────────────────────────────
// • TypeOrmModule gives the stock-microservice direct Postgres access for
//   SELECT FOR UPDATE (pessimistic locking — F-05).
// • ClientsModule.register with Transport.KAFKA wires up the ClientKafka so
//   the service can emit STOCK_RESERVED / STOCK_RESERVATION_FAILED (F-04).
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // Direct DB access — required for SELECT FOR UPDATE (no TCP hop)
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
        // synchronize must be false — products table is owned by products-microservice
        synchronize: false,
        entities: [Product],
        logging: process.env.NODE_ENV === 'development',
      }),
    }),
    TypeOrmModule.forFeature([Product]),

    // ─── F-03: NestJS ClientKafka (producer only) ────────────────────────────
    // Stock-microservice produces STOCK_RESERVED / STOCK_RESERVATION_FAILED events.
    // It consumes ORDER_CREATED via the main.ts Kafka microservice transport.
    ClientsModule.register([
      {
        name: SERVICES.KAFKA.name,
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'stock-producer',
            brokers: [`${SERVICES.KAFKA.host}:${SERVICES.KAFKA.port}`],
          },
          producer: {
            allowAutoTopicCreation: true,
          },
        },
      },
    ]),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
