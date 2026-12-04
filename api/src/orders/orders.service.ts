import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { canTransition, normalizeAlgerianPhone, type OrderStatus, type QuoteResponse } from '@wassit/shared';
import { findProduct } from '../catalog/catalog';
import { Clock } from '../common/clock';
import { conflict, invalid, notFound, tooMany, unprocessable } from '../common/domain-error';
import { CouriersService } from '../couriers/couriers.service';
import type { CreateOrderDto, QuoteQueryDto } from './dto/order.dto';
import { assessNewOrder, GUARD_RULES } from './fraud-guard';
import { referenceFor, type Order } from './order';
import { OrdersRepository } from './storage/orders.repository';

/**
 * The order pipeline:  quote → place → confirm → ship (courier) → deliver.
 * Business rules live here; HTTP lives in the controller; storage lives in
 * the repository. Each one can change without touching the others.
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly couriers: CouriersService,
    private readonly clock: Clock,
  ) {}

  /** What the customer sees before ordering: the delivery options and the product subtotal. */
  quote(query: QuoteQueryDto): QuoteResponse {
    const product = findProduct(query.productId);
    if (!product) throw notFound('PRODUCT_NOT_FOUND', 'This product does not exist.');
    return { quotes: this.couriers.quotes(query.wilayaCode, query.deliveryType), subtotal: product.price * query.quantity };
  }

  /** Places an order. `created: false` = it was a double click and the first order is returned. */
  async place(input: CreateOrderDto): Promise<{ order: Order; created: boolean }> {
    const product = findProduct(input.productId);
    if (!product) throw notFound('PRODUCT_NOT_FOUND', 'This product does not exist.');

    const phone = normalizeAlgerianPhone(input.phone);
    if (!phone) throw invalid('INVALID_PHONE', 'Enter an Algerian mobile number (05, 06 or 07 followed by 8 digits).');

    const now = this.clock.now();
    const recent = await this.orders.findByPhoneSince(phone, new Date(now.getTime() - GUARD_RULES.rateWindowMs));
    const decision = assessNewOrder(recent, product.id, now);
    if (decision.kind === 'duplicate') {
      const existing = await this.orders.findById(decision.existingOrderId);
      if (existing) return { order: existing, created: false };
    }
    if (decision.kind === 'reject') {
      throw tooMany('TOO_MANY_ORDERS', 'Too many orders from this phone number. Please try again later.');
    }

    // The courier and the price are chosen here, on the server, at the moment of the order.
    const delivery = this.couriers.best(input.wilayaCode, input.deliveryType);
    if (!delivery) throw unprocessable('NO_COURIER', 'No delivery available to this wilaya with this delivery type.');

    const id = randomUUID();
    const subtotal = product.price * input.quantity;
    const order: Order = {
      id,
      reference: referenceFor(id),
      productId: product.id,
      productName: product.name,
      unitPrice: product.price,
      quantity: input.quantity,
      customerName: input.customerName.trim(),
      phone,
      wilayaCode: input.wilayaCode,
      address: input.address.trim(),
      deliveryType: input.deliveryType,
      courierId: delivery.courierId,
      deliveryPrice: delivery.price,
      total: subtotal + delivery.price,
      status: 'new',
      trackingNumber: null,
      history: [{ status: 'new', at: now.toISOString() }],
      createdAt: now,
      updatedAt: now,
    };
    return { order: await this.orders.save(order), created: true };
  }

  list(status?: OrderStatus): Promise<Order[]> {
    return this.orders.list({ status, limit: 100 });
  }

  async get(id: string): Promise<Order> {
    const order = await this.orders.findById(id);
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.');
    return order;
  }

  /**
   * Moves an order along the state machine. Shipping hands the parcel to the
   * courier FIRST and only then saves "shipped": if the courier refuses, the
   * order stays "confirmed" and the merchant can retry.
   */
  async changeStatus(id: string, to: OrderStatus): Promise<Order> {
    const order = await this.get(id);
    if (!canTransition(order.status, to)) {
      throw conflict('INVALID_TRANSITION', `An order that is "${order.status}" can't become "${to}".`);
    }

    if (to === 'shipped') {
      const courier = this.couriers.get(order.courierId);
      if (!courier) throw unprocessable('COURIER_UNAVAILABLE', 'The courier of this order is no longer available.');
      const { trackingNumber } = await courier.createParcel({
        orderReference: order.reference,
        customerName: order.customerName,
        phone: order.phone,
        wilayaCode: order.wilayaCode,
        address: order.address,
        deliveryType: order.deliveryType,
        amountToCollect: order.total,
      });
      order.trackingNumber = trackingNumber;
      this.logger.log(`${order.reference} handed to ${courier.name} (${trackingNumber})`);
    }

    const now = this.clock.now();
    order.status = to;
    order.updatedAt = now;
    order.history = [...order.history, { status: to, at: now.toISOString() }];
    return this.orders.save(order);
  }
}
