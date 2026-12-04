import type { ApiError, CreateOrderInput, DeliveryType, OrderStatus, OrderView, Product, QuoteResponse } from '@wassit/shared';

/**
 * Every call to the API goes through here. The return types come from the
 * shared package, so if the API changes a field, this file stops compiling.
 */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e; // cancelled on purpose: let the caller ignore it
    throw new ApiRequestError(0, 'NETWORK', 'Connexion impossible. Vérifiez votre réseau.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data as Partial<ApiError> | null;
    throw new ApiRequestError(res.status, err?.code ?? 'HTTP_ERROR', err?.message ?? `Erreur ${res.status}`);
  }
  return data as T;
}

export const api = {
  products: () => call<Product[]>('/products'),

  quote: (q: { productId: string; quantity: number; wilayaCode: number; deliveryType: DeliveryType }, signal?: AbortSignal) =>
    call<QuoteResponse>(`/quotes?${new URLSearchParams({ ...q, quantity: String(q.quantity), wilayaCode: String(q.wilayaCode) })}`, { signal }),

  placeOrder: (input: CreateOrderInput) => call<OrderView>('/orders', { method: 'POST', body: JSON.stringify(input) }),

  orders: (status?: OrderStatus) => call<OrderView[]>(`/orders${status ? `?status=${status}` : ''}`),

  changeStatus: (id: string, status: OrderStatus) =>
    call<OrderView>(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};
