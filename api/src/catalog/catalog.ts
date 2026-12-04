import type { Product } from '@wassit/shared';

/**
 * A fixed catalogue: the demo is about the order pipeline, not product
 * management. What matters is that the PRICE comes from here, on the
 * server — never from the request, or a customer could set their own price.
 */
const PRODUCTS: readonly Product[] = [
  { id: 'baby-walker', name: 'Trotteur musical 3-en-1', price: 6500, imageUrl: '/products/baby-walker.svg' },
  { id: 'kids-scooter', name: 'Trottinette enfant lumineuse', price: 4900, imageUrl: '/products/kids-scooter.svg' },
  { id: 'lunch-box', name: 'Boîte à goûter isotherme', price: 1800, imageUrl: '/products/lunch-box.svg' },
];

export function listProducts(): readonly Product[] {
  return PRODUCTS;
}

export function findProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}
