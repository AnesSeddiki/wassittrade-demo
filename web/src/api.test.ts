import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiRequestError } from './api';

const respond = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })));

describe('api client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the typed body on success', async () => {
    respond(200, [{ id: 'p', name: 'P', price: 100, imageUrl: '' }]);
    await expect(api.products()).resolves.toEqual([{ id: 'p', name: 'P', price: 100, imageUrl: '' }]);
  });

  it("turns the API's error shape into an ApiRequestError with its code", async () => {
    respond(429, { statusCode: 429, code: 'TOO_MANY_ORDERS', message: 'Too many orders' });
    const err = await api.placeOrder({ productId: 'p', quantity: 1, customerName: 'A', phone: '0661234567', wilayaCode: 16, address: 'x', deliveryType: 'home' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ status: 429, code: 'TOO_MANY_ORDERS' });
  });

  it('reports a network failure as NETWORK', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(api.orders()).rejects.toMatchObject({ code: 'NETWORK' });
  });
});
