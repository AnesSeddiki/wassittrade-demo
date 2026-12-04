import { randomInt } from 'node:crypto';
import type { DeliveryType } from '@wassit/shared';
import { CourierAdapter, ParcelRequest, SOUTH_WILAYAS } from './courier';

/**
 * A simulated courier that only delivers to its pick-up points ("desk"),
 * in every wilaya, at a flat price per zone. It shows why prices are
 * compared per order: for desk delivery outside Algiers it is often the
 * cheaper option; for home delivery it isn't an option at all.
 */
export class DeskPointCourier implements CourierAdapter {
  readonly id = 'desk-point';
  readonly name = 'Desk Point';

  quote(wilayaCode: number, deliveryType: DeliveryType): number | null {
    if (deliveryType === 'home') return null;
    return SOUTH_WILAYAS.has(wilayaCode) ? 650 : 350;
  }

  async createParcel(parcel: ParcelRequest): Promise<{ trackingNumber: string }> {
    return { trackingNumber: `DP${String(parcel.wilayaCode).padStart(2, '0')}${randomInt(1000000, 9999999)}` };
  }
}
