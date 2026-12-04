import type { DeliveryType } from '@wassit/shared';

/**
 * What the order pipeline needs from ANY delivery company. Real couriers
 * each have their own API, auth and quirks; each one gets an adapter that
 * hides them behind this interface, so adding a courier never touches the
 * order code (the "strategy" / "ports and adapters" pattern).
 */
export interface CourierAdapter {
  readonly id: string;
  readonly name: string;
  /** Delivery price in DA, or null when this courier doesn't serve that wilaya / delivery type. */
  quote(wilayaCode: number, deliveryType: DeliveryType): number | null;
  /** Hands the parcel to the courier; returns its tracking number. */
  createParcel(parcel: ParcelRequest): Promise<{ trackingNumber: string }>;
}

export interface ParcelRequest {
  orderReference: string;
  customerName: string;
  phone: string;
  wilayaCode: number;
  address: string;
  deliveryType: DeliveryType;
  /** What the courier collects at the door (product + delivery). */
  amountToCollect: number;
}

/** Nest injection token for "all the couriers" (an interface has no runtime value to inject by). */
export const COURIERS = Symbol('COURIERS');

/** The far-south wilayas: longer trips, higher prices, fewer couriers. */
export const SOUTH_WILAYAS: ReadonlySet<number> = new Set([1, 8, 11, 33, 37, 49, 50, 52, 53, 54, 56]);
