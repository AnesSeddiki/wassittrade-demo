import { CouriersService } from './couriers.service';
import { DeskPointCourier } from './desk-point.courier';
import { FastExpressCourier } from './fast-express.courier';

describe('CouriersService', () => {
  const couriers = new CouriersService([new FastExpressCourier(), new DeskPointCourier()]);

  it('home delivery in Algiers: only Fast Express delivers to the door', () => {
    expect(couriers.quotes(16, 'home')).toEqual([{ courierId: 'fast-express', courierName: 'Fast Express', price: 400 }]);
  });

  it('desk delivery in Oran: both answer, cheapest first', () => {
    expect(couriers.quotes(31, 'desk').map((q) => [q.courierId, q.price])).toEqual([
      ['desk-point', 350],
      ['fast-express', 450],
    ]);
    expect(couriers.best(31, 'desk')?.courierId).toBe('desk-point');
  });

  it('nobody delivers to the door in Tindouf', () => {
    expect(couriers.best(37, 'home')).toBeNull();
  });

  it('each courier makes its own tracking numbers', async () => {
    const parcel = { orderReference: 'WT-1', customerName: 'A', phone: '0661234567', wilayaCode: 16, address: 'x', deliveryType: 'home' as const, amountToCollect: 1 };
    await expect(couriers.get('fast-express')!.createParcel(parcel)).resolves.toEqual({ trackingNumber: expect.stringMatching(/^FE-16-\d{6}$/) });
    await expect(couriers.get('desk-point')!.createParcel(parcel)).resolves.toEqual({ trackingNumber: expect.stringMatching(/^DP16\d{7}$/) });
  });
});
