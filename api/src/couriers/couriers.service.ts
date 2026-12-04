import { Inject, Injectable } from '@nestjs/common';
import type { DeliveryQuote, DeliveryType } from '@wassit/shared';
import { COURIERS, CourierAdapter } from './courier';

/** Asks every courier for a price and keeps the ones that answered, cheapest first. */
@Injectable()
export class CouriersService {
  constructor(@Inject(COURIERS) private readonly couriers: readonly CourierAdapter[]) {}

  quotes(wilayaCode: number, deliveryType: DeliveryType): DeliveryQuote[] {
    const quotes: DeliveryQuote[] = [];
    for (const courier of this.couriers) {
      const price = courier.quote(wilayaCode, deliveryType);
      if (price !== null) quotes.push({ courierId: courier.id, courierName: courier.name, price });
    }
    return quotes.sort((a, b) => a.price - b.price);
  }

  /** The cheapest courier for this delivery, or null when nobody serves it. */
  best(wilayaCode: number, deliveryType: DeliveryType): DeliveryQuote | null {
    return this.quotes(wilayaCode, deliveryType)[0] ?? null;
  }

  get(id: string): CourierAdapter | undefined {
    return this.couriers.find((c) => c.id === id);
  }
}
