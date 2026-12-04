import { randomInt } from 'node:crypto';
import type { DeliveryType } from '@wassit/shared';
import { CourierAdapter, ParcelRequest, SOUTH_WILAYAS } from './courier';

/** Wilayas around Algiers: the cheapest zone for this courier. */
const CENTER = new Set([9, 10, 15, 16, 26, 35, 42, 44]);
/** Not served at all (no agency there). */
const NOT_SERVED = new Set([33, 37, 50, 54, 56]);

/**
 * A simulated courier: home and desk delivery, three price zones.
 * In a real app, createParcel() would call the courier's HTTP API; here it
 * only invents a tracking number, so the demo runs without any account.
 */
export class FastExpressCourier implements CourierAdapter {
  readonly id = 'fast-express';
  readonly name = 'Fast Express';

  quote(wilayaCode: number, deliveryType: DeliveryType): number | null {
    if (NOT_SERVED.has(wilayaCode)) return null;
    if (CENTER.has(wilayaCode)) return deliveryType === 'home' ? 400 : 300;
    if (SOUTH_WILAYAS.has(wilayaCode)) return deliveryType === 'home' ? 1100 : 750;
    return deliveryType === 'home' ? 600 : 450;
  }

  async createParcel(parcel: ParcelRequest): Promise<{ trackingNumber: string }> {
    return { trackingNumber: `FE-${parcel.wilayaCode}-${randomInt(100000, 999999)}` };
  }
}
