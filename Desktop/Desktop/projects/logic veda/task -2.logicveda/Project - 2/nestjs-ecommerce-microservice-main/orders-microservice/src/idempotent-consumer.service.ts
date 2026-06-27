import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessedEvent } from './entities/processed-event.entity';

@Injectable()
export class IdempotentConsumer {
  private readonly logger = new Logger(IdempotentConsumer.name);

  constructor(
    @InjectRepository(ProcessedEvent)
    private readonly processedEventRepo: Repository<ProcessedEvent>,
  ) {}

  /**
   * Wraps event execution with atomic DB-level event deduplication.
   */
  async consume(eventId: string, action: () => Promise<void>): Promise<boolean> {
    if (!eventId) {
      this.logger.warn('Event processed without Idempotency ID (missing eventId).');
      await action();
      return true;
    }

    try {
      // Atomic insert checks if eventId already exists (throws PK exception if duplicate)
      const record = this.processedEventRepo.create({ eventId });
      await this.processedEventRepo.save(record);
    } catch (error) {
      this.logger.warn(`Duplicate event bypass: ${eventId} has already been processed.`);
      return false; // Skips execution, preventing double updates
    }

    try {
      await action();
      return true;
    } catch (err) {
      this.logger.error(`Handler execution failed for event ${eventId}. Reverting registry...`);
      // Delete event check so it can retry later
      await this.processedEventRepo.delete({ eventId });
      throw err;
    }
  }
}
