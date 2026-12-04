import type { DeliveryType, OrderStatus, OrderView } from '@wassit/shared';

/** An order as the service works with it (dates as Date, not strings). */
export interface Order {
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
  history: { status: OrderStatus; at: string }[];
  createdAt: Date;
  updatedAt: Date;
}

/** Short, human reference for phone calls and parcels: "WT-3F9A1C2B". */
export const referenceFor = (id: string) => `WT-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

/** Order → what the API returns (the one place that decides the response shape). */
export function toView(order: Order): OrderView {
  return {
    id: order.id,
    reference: order.reference,
    productId: order.productId,
    productName: order.productName,
    unitPrice: order.unitPrice,
    quantity: order.quantity,
    customerName: order.customerName,
    phone: order.phone,
    wilayaCode: order.wilayaCode,
    address: order.address,
    deliveryType: order.deliveryType,
    courierId: order.courierId,
    deliveryPrice: order.deliveryPrice,
    total: order.total,
    status: order.status,
    trackingNumber: order.trackingNumber,
    history: order.history,
    createdAt: order.createdAt.toISOString(),
  };
}
