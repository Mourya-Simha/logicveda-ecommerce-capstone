import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

// ─── F-05: Pessimistic Locking Target Entity ─────────────────────────────────
// The stock-microservice owns its own TypeORM connection to the same shared
// Postgres database. This entity mirrors the 'products' table so we can issue
// a SELECT ... FOR UPDATE query directly — bypassing TCP round-trips and
// enabling true row-level pessimistic locking.
//
// @VersionColumn adds an optimistic-lock version field as a safety net. The
// primary isolation mechanism is still SELECT FOR UPDATE (pessimistic).
@Entity('products')
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column('decimal', { precision: 10, scale: 2 })
  price: number;

  @Column()
  stock: number;

  @Column({ default: true })
  isActive: boolean;

  @VersionColumn()
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
