import type { DeliveryType, OrderStatus } from '@wassit/shared';
import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { Order } from '../order';

/** The `orders` table. The id is made in code (randomUUID), so both storages behave the same. */
@Entity('orders')
@Index('IDX_orders_phone_created', ['phone', 'createdAt'])
@Index('IDX_orders_status_created', ['status', 'createdAt'])
export class OrderEntity implements Order {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 16, unique: true })
  reference!: string;

  @Column({ type: 'varchar', length: 64 })
  productId!: string;

  @Column({ type: 'varchar', length: 200 })
  productName!: string;

  /** Money in whole dinars: integers, never floats. */
  @Column({ type: 'integer' })
  unitPrice!: number;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ type: 'varchar', length: 100 })
  customerName!: string;

  @Column({ type: 'varchar', length: 10 })
  phone!: string;

  @Column({ type: 'smallint' })
  wilayaCode!: number;

  @Column({ type: 'varchar', length: 300 })
  address!: string;

  @Column({ type: 'varchar', length: 8 })
  deliveryType!: DeliveryType;

  @Column({ type: 'varchar', length: 32 })
  courierId!: string;

  @Column({ type: 'integer' })
  deliveryPrice!: number;

  @Column({ type: 'integer' })
  total!: number;

  @Column({ type: 'varchar', length: 16 })
  status!: OrderStatus;

  @Column({ type: 'varchar', length: 40, nullable: true })
  trackingNumber!: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history!: { status: OrderStatus; at: string }[];

  @Column({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  updatedAt!: Date;
}
