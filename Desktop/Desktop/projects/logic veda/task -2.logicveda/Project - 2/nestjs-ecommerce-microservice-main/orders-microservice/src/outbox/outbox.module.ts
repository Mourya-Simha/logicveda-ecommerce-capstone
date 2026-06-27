import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutboxEvent } from './outbox.entity';
import { OutboxService } from './outbox.service';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { SERVICES } from '@my/common';

@Module({
  imports: [
    TypeOrmModule.forFeature([OutboxEvent]),
    ClientsModule.register([
      {
        name: SERVICES.KAFKA.name,
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'orders-outbox-producer',
            brokers: [`${SERVICES.KAFKA.host}:${SERVICES.KAFKA.port}`],
          },
          producer: {
            allowAutoTopicCreation: true,
          },
        },
      },
    ]),
  ],
  providers: [OutboxService],
  exports: [TypeOrmModule, OutboxService],
})
export class OutboxModule {}
