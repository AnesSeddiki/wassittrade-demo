import type { OrderStatus } from '@wassit/shared';
import type { Order } from '../order';

/**
 * What the order service needs from storage — and nothing about HOW it is
 * stored. Two implementations: PostgreSQL (TypeORM) in production, and an
 * in-memory one for tests and for running the demo without a database.
 * An abstract class (not an interface) so Nest can use it as the injection token.
 */
export abstract class OrdersRepository {
  abstract save(order: Order): Promise<Order>;
  abstract findById(id: string): Promise<Order | null>;
  /** Newest first. */
  abstract list(filter: { status?: OrderStatus; limit: number }): Promise<Order[]>;
  /** This phone's orders created at or after `since` (for the fake-order rules). */
  abstract findByPhoneSince(phone: string, since: Date): Promise<Order[]>;
}
