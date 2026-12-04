import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { OrderEntity } from '../orders/storage/order.entity';

/** Used by the TypeORM CLI (npm run migration:run) — the app itself runs migrations on start. */
export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [OrderEntity],
  migrations: [__dirname + '/migrations/*.js'],
});
