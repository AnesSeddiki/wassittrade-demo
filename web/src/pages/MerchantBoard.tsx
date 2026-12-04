import { nextStatuses, ORDER_STATUSES, wilayaName, type OrderStatus, type OrderView } from '@wassit/shared';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '../api';
import { ACTION_LABELS, formatDA, formatDateTime, STATUS_LABELS } from '../format';

/**
 * The merchant's side: orders by status, and on each order ONLY the moves
 * the state machine allows (read from the shared package). The API checks
 * the same table again, so the buttons are a convenience, not the security.
 */
export function MerchantBoard() {
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrders(await api.orders(filter === 'all' ? undefined : filter));
    } catch (e) {
      setError((e as ApiRequestError).message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function move(order: OrderView, to: OrderStatus) {
    setBusyId(order.id);
    setError(null);
    try {
      const updated = await api.changeStatus(order.id, to);
      // Replace it in place; drop it if it no longer matches the open filter.
      setOrders((list) => list.flatMap((o) => (o.id !== updated.id ? [o] : filter === 'all' || updated.status === filter ? [updated] : [])));
    } catch (e) {
      setError(`${order.reference} : ${(e as ApiRequestError).message}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="board">
      <div className="board-head">
        <h2>Commandes</h2>
        <button type="button" onClick={() => void load()} disabled={loading}>
          Actualiser
        </button>
      </div>

      <div className="tabs" role="tablist">
        {(['all', ...ORDER_STATUSES] as const).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={filter === s} className={filter === s ? 'tab active' : 'tab'} onClick={() => setFilter(s)}>
            {s === 'all' ? 'Toutes' : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {loading && <p className="muted">Chargement…</p>}
      {!loading && orders.length === 0 && <p className="muted empty">Aucune commande ici pour l'instant. Passez-en une depuis l'onglet « Commander ».</p>}

      <ul className="orders">
        {orders.map((o) => (
          <li key={o.id} className="card order">
            <div className="order-top">
              <strong>{o.reference}</strong>
              <span className={`badge ${o.status}`}>{STATUS_LABELS[o.status]}</span>
            </div>
            <p>
              {o.customerName} · <a href={`tel:${o.phone}`}>{o.phone}</a>
            </p>
            <p className="muted">
              {wilayaName(o.wilayaCode)} · {o.deliveryType === 'home' ? 'domicile' : 'bureau'} · {o.address}
            </p>
            <p>
              {o.productName} × {o.quantity} · <strong>{formatDA(o.total)}</strong>
            </p>
            <p className="muted">
              {o.courierId}
              {o.trackingNumber && <> · suivi {o.trackingNumber}</>} · {formatDateTime(o.createdAt)}
            </p>
            <div className="actions">
              {nextStatuses(o.status).map((to) => (
                <button key={to} type="button" className={to === 'cancelled' || to === 'returned' ? 'danger' : 'primary'} disabled={busyId === o.id} onClick={() => void move(o, to)}>
                  {ACTION_LABELS[to]}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
