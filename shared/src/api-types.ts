import type { OrderStatus } from './order-status';

/**
 * The shapes that travel over HTTP. The API returns them, the web app reads
 * them: one definition, so a renamed field breaks the build on both sides
 * instead of breaking production on one.
 * Money is always an integer number of dinars (DA): no floats for money.
 */
export type DeliveryType = 'home' | 'desk';

export interface Product {
  id: string;
  name: string;
  price: number;
  imageUrl: string;
}

export interface CreateOrderInput {
  productId: string;
  quantity: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  address: string;
  deliveryType: DeliveryType;
}

export interface DeliveryQuote {
  courierId: string;
  courierName: string;
  price: number;
}

export interface QuoteResponse {
  /** Cheapest courier first; empty when no courier serves that wilaya / delivery type. */
  quotes: DeliveryQuote[];
  subtotal: number;
}

export interface StatusChange {
  status: OrderStatus;
  at: string;
}

export interface OrderView {
  id: string;
  reference: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  address: string;
  deliveryType: DeliveryType;
  courierId: string;
  deliveryPrice: number;
  total: number;
  status: OrderStatus;
  trackingNumber: string | null;
  history: StatusChange[];
  createdAt: string;
}

/** What every error response looks like. `code` is stable, `message` is for humans. */
export interface ApiError {
  statusCode: number;
  code: string;
  message: string;
}
