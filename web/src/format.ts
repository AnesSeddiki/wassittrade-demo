import type { OrderStatus } from '@wassit/shared';

const dinars = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 });

/** 6500 → "6 500 DA" (the thousands space can't break across lines). */
export function formatDA(amount: number): string {
  return `${dinars.format(amount).replace(/\s/g, ' ')} DA`;
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Nouvelle',
  confirmed: 'Confirmée',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée',
  returned: 'Retournée',
};

/** The merchant's button for each move ("confirmed" → "Confirmer"). */
export const ACTION_LABELS: Record<OrderStatus, string> = {
  new: 'Nouvelle',
  confirmed: 'Confirmer',
  shipped: 'Expédier',
  delivered: 'Marquer livrée',
  cancelled: 'Annuler',
  returned: 'Marquer retournée',
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('fr-DZ', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
