import { Injectable } from '@nestjs/common';
import type { OrderStatus } from '@wassit/shared';
import type { Order } from '../order';
import { OrdersRepository } from './orders.repository';

/** Orders kept in a Map. Copies go in and out, so callers can't change stored data by accident. */
@Injectable()
export class InMemoryOrdersRepository extends OrdersRepository {
  private readonly orders = new Map<string, Order>();

  async save(order: Order): Promise<Order> {
    this.orders.set(order.id, structuredClone(order));
    return structuredClone(order);
  }

  async findById(id: string): Promise<Order | null> {
    const order = this.orders.get(id);
    return order ? structuredClone(order) : null;
  }

  async list(filter: { status?: OrderStatus; limit: number }): Promise<Order[]> {
    return [...this.orders.values()]
      .filter((o) => !filter.status || o.status === filter.status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, filter.limit)
      .map((o) => structuredClone(o));
  }

  async findByPhoneSince(phone: string, since: Date): Promise<Order[]> {
    return [...this.orders.values()].filter((o) => o.phone === phone && o.createdAt >= since).map((o) => structuredClone(o));
  }
}
