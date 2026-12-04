import { Clock } from '../common/clock';
import { DomainError } from '../common/domain-error';
import type { CourierAdapter } from '../couriers/courier';
import { CouriersService } from '../couriers/couriers.service';
import { DeskPointCourier } from '../couriers/desk-point.courier';
import { FastExpressCourier } from '../couriers/fast-express.courier';
import type { CreateOrderDto } from './dto/order.dto';
import { OrdersService } from './orders.service';
import { InMemoryOrdersRepository } from './storage/in-memory-orders.repository';

/** A clock the test moves by hand. */
class FakeClock extends Clock {
  constructor(private t = new Date('2026-12-04T12:00:00Z')) {
    super();
  }
  now() {
    return new Date(this.t);
  }
  advanceMinutes(m: number) {
    this.t = new Date(this.t.getTime() + m * 60_000);
  }
}

const input = (over: Partial<CreateOrderDto> = {}): CreateOrderDto => ({
  productId: 'baby-walker',
  quantity: 2,
  customerName: 'Amina B.',
  phone: '0661 23 45 67',
  wilayaCode: 16,
  address: 'Cité 200 logements, Bab Ezzouar',
  deliveryType: 'home',
  ...over,
});

function setup(couriers: CourierAdapter[] = [new FastExpressCourier(), new DeskPointCourier()]) {
  const clock = new FakeClock();
  const repo = new InMemoryOrdersRepository();
  const service = new OrdersService(repo, new CouriersService(couriers), clock);
  return { service, clock, repo };
}

/** Runs `fn` and returns the DomainError code it threw. */
async function codeOf(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  throw new Error('expected a DomainError');
}

describe('OrdersService', () => {
  it('places an order: server price, normalized phone, cheapest courier, history started', async () => {
    const { service } = setup();
    const { order, created } = await service.place(input());
    expect(created).toBe(true);
    expect(order).toMatchObject({
      phone: '0661234567',
      unitPrice: 6500,
      courierId: 'fast-express',
      deliveryPrice: 400,
      total: 6500 * 2 + 400,
      status: 'new',
      history: [{ status: 'new', at: '2026-12-04T12:00:00.000Z' }],
    });
    expect(order.reference).toMatch(/^WT-[0-9A-F]{8}$/);
  });

  it('refuses a bad phone, an unknown product and a wilaya nobody delivers to', async () => {
    const { service } = setup();
    expect(await codeOf(() => service.place(input({ phone: '0123' })))).toBe('INVALID_PHONE');
    expect(await codeOf(() => service.place(input({ productId: 'nope' })))).toBe('PRODUCT_NOT_FOUND');
    expect(await codeOf(() => service.place(input({ wilayaCode: 37 })))).toBe('NO_COURIER');
  });

  it('a double click returns the first order instead of creating a second one', async () => {
    const { service, repo } = setup();
    const first = await service.place(input());
    const again = await service.place(input({ phone: '+213661234567' })); // same number, written differently
    expect(again).toEqual({ order: first.order, created: false });
    expect(await repo.list({ limit: 10 })).toHaveLength(1);
  });

  it('blocks a 4th order from one phone within 10 minutes, then lets it through later', async () => {
    const { service, clock } = setup();
    for (const productId of ['baby-walker', 'kids-scooter', 'lunch-box']) {
      await service.place(input({ productId }));
      clock.advanceMinutes(3);
    }
    expect(await codeOf(() => service.place(input({ quantity: 1 })))).toBe('TOO_MANY_ORDERS');
    clock.advanceMinutes(10);
    expect((await service.place(input({ quantity: 1 }))).created).toBe(true);
  });

  it('runs the whole pipeline: confirm → ship (tracking number) → deliver', async () => {
    const { service, clock } = setup();
    const { order } = await service.place(input());
    clock.advanceMinutes(30);
    await service.changeStatus(order.id, 'confirmed');
    const shipped = await service.changeStatus(order.id, 'shipped');
    expect(shipped.trackingNumber).toMatch(/^FE-16-\d{6}$/);
    const delivered = await service.changeStatus(order.id, 'delivered');
    expect(delivered.history.map((h) => h.status)).toEqual(['new', 'confirmed', 'shipped', 'delivered']);
  });

  it('refuses a move the state machine does not allow', async () => {
    const { service } = setup();
    const { order } = await service.place(input());
    expect(await codeOf(() => service.changeStatus(order.id, 'shipped'))).toBe('INVALID_TRANSITION');
    expect(await codeOf(() => service.changeStatus('00000000-0000-4000-8000-000000000000', 'confirmed'))).toBe('ORDER_NOT_FOUND');
  });

  it('if the courier refuses the parcel, the order stays "confirmed" (nothing half-saved)', async () => {
    const broken: CourierAdapter = {
      id: 'broken',
      name: 'Broken',
      quote: () => 100,
      createParcel: async () => {
        throw new Error('courier API down');
      },
    };
    const { service } = setup([broken]);
    const { order } = await service.place(input());
    await service.changeStatus(order.id, 'confirmed');
    await expect(service.changeStatus(order.id, 'shipped')).rejects.toThrow('courier API down');
    expect((await service.get(order.id)).status).toBe('confirmed');
  });
});
