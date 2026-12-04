import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { OrderStatus } from '@wassit/shared';
import { MoreThanOrEqual, Repository } from 'typeorm';
import type { Order } from '../order';
import { OrderEntity } from './order.entity';
import { OrdersRepository } from './orders.repository';

/** The PostgreSQL storage. Each query here is backed by one of the indexes on OrderEntity. */
@Injectable()
export class TypeOrmOrdersRepository extends OrdersRepository {
  constructor(@InjectRepository(OrderEntity) private readonly repo: Repository<OrderEntity>) {
    super();
  }

  save(order: Order): Promise<Order> {
    return this.repo.save(this.repo.create(order));
  }

  findById(id: string): Promise<Order | null> {
    return this.repo.findOne({ where: { id } });
  }

  list(filter: { status?: OrderStatus; limit: number }): Promise<Order[]> {
    return this.repo.find({
      where: filter.status ? { status: filter.status } : {},
      order: { createdAt: 'DESC' },
      take: filter.limit,
    });
  }

  findByPhoneSince(phone: string, since: Date): Promise<Order[]> {
    return this.repo.find({ where: { phone, createdAt: MoreThanOrEqual(since) } });
  }
}
