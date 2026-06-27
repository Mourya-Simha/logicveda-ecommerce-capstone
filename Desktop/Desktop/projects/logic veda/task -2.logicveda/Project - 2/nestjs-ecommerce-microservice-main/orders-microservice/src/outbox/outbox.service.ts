import { Injectable, Logger, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OutboxEvent } from './outbox.entity';
import { ClientKafka } from '@nestjs/microservices';
import { SERVICES } from '@my/common';

@Injectable()
export class OutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxService.name);
  private isProcessing = false;
  private intervalId: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(OutboxEvent)
    private readonly outboxRepository: Repository<OutboxEvent>,
    @Inject(SERVICES.KAFKA.name)
    private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.kafkaClient.connect();
    this.logger.log('Outbox Kafka producer connected');
    
    // Start background relayer worker polling every 2 seconds
    this.intervalId = setInterval(() => this.processOutbox(), 2000);
  }

  onModuleDestroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  async processOutbox() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const pendingEvents = await this.outboxRepository.find({
        where: { status: 'PENDING' },
        order: { createdAt: 'ASC' },
        take: 20,
      });

      if (pendingEvents.length === 0) {
        this.isProcessing = false;
        return;
      }

      for (const event of pendingEvents) {
        try {
          this.logger.log(`Relaying outbox event ${event.id} to topic ${event.eventType}`);
          
          this.kafkaClient.emit(event.eventType, {
            value: event.payload,
          });

          event.status = 'PROCESSED';
          await this.outboxRepository.save(event);
        } catch (err) {
          this.logger.error(`Failed to publish event ${event.id}: ${err.message}`);
          event.status = 'FAILED';
          await this.outboxRepository.save(event);
        }
      }
    } catch (err) {
      this.logger.error(`Error processing outbox: ${err.message}`);
    } finally {
      this.isProcessing = false;
    }
  }
}
