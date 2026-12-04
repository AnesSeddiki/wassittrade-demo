import { DynamicModule, Module, Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clock, SystemClock } from '../common/clock';
import { CouriersModule } from '../couriers/couriers.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { InMemoryOrdersRepository } from './storage/in-memory-orders.repository';
import { OrderEntity } from './storage/order.entity';
import { OrdersRepository } from './storage/orders.repository';
import { TypeOrmOrdersRepository } from './storage/typeorm-orders.repository';

export type Storage = 'postgres' | 'memory';

/**
 * The storage is chosen when the app starts. OrdersService only asks for
 * "an OrdersRepository" and never knows which one it got — that is what
 * makes it testable without a database.
 */
@Module({})
export class OrdersModule {
  static register(storage: Storage): DynamicModule {
    const repository: Provider =
      storage === 'postgres'
        ? { provide: OrdersRepository, useClass: TypeOrmOrdersRepository }
        : { provide: OrdersRepository, useClass: InMemoryOrdersRepository };
    return {
      module: OrdersModule,
      imports: [CouriersModule, ...(storage === 'postgres' ? [TypeOrmModule.forFeature([OrderEntity])] : [])],
      controllers: [OrdersController],
      providers: [OrdersService, repository, { provide: Clock, useClass: SystemClock }],
    };
  }
}
