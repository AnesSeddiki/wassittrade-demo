import { normalizeAlgerianPhone, WILAYAS, type DeliveryType, type OrderView, type Product, type QuoteResponse } from '@wassit/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiRequestError } from '../api';
import { formatDA } from '../format';
import { useDebouncedValue } from '../useDebouncedValue';

type QuoteState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; data: QuoteResponse } | { status: 'error'; message: string };

/**
 * The customer's side: pick a product, fill the form, see the exact total
 * (with delivery) BEFORE ordering. Cash on delivery means nobody pays
 * online, so a clear total and a valid phone are what make a real order.
 */
export function OrderPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [wilayaCode, setWilayaCode] = useState(16);
  const [address, setAddress] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('home');
  const [quote, setQuote] = useState<QuoteState>({ status: 'idle' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [placed, setPlaced] = useState<OrderView | null>(null);

  useEffect(() => {
    api
      .products()
      .then((list) => {
        setProducts(list);
        setProductId((id) => id || list[0]?.id || '');
      })
      .catch((e: ApiRequestError) => setError({ code: e.code, message: e.message }));
  }, []);

  // Live price: re-asked when the order changes, but only once the customer stops clicking.
  const quoteKey = useDebouncedValue(JSON.stringify({ productId, quantity, wilayaCode, deliveryType }), 250);
  useEffect(() => {
    const q = JSON.parse(quoteKey) as { productId: string; quantity: number; wilayaCode: number; deliveryType: DeliveryType };
    if (!q.productId) return;
    // If the customer changes the wilaya again before the answer arrives, the old request is
    // cancelled — so a slow old answer can never overwrite the new price.
    const controller = new AbortController();
    setQuote({ status: 'loading' });
    api
      .quote(q, controller.signal)
      .then((data) => setQuote({ status: 'ready', data }))
      .catch((e) => {
        if (!controller.signal.aborted) setQuote({ status: 'error', message: e.message });
      });
    return () => controller.abort();
  }, [quoteKey]);

  // The same rule the API applies (shared code): the customer sees the problem before sending.
  const phoneOk = normalizeAlgerianPhone(phone) !== null;
  const best = quote.status === 'ready' ? quote.data.quotes[0] : undefined;
  const canSubmit = !!productId && phoneOk && customerName.trim().length >= 2 && address.trim().length >= 3 && !!best && !submitting;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      setPlaced(await api.placeOrder({ productId, quantity, customerName, phone, wilayaCode, address, deliveryType }));
    } catch (err) {
      const apiErr = err as ApiRequestError;
      setError({ code: apiErr.code, message: apiErr.message });
    } finally {
      setSubmitting(false);
    }
  }

  if (placed) {
    return (
      <section className="card done">
        <h2>Commande reçue</h2>
        <p>
          Référence <strong>{placed.reference}</strong>. Nous vous appelons au <strong>{placed.phone}</strong> pour la confirmer.
        </p>
        <p className="total">À payer à la livraison : {formatDA(placed.total)}</p>
        <button type="button" onClick={() => setPlaced(null)}>
          Nouvelle commande
        </button>
      </section>
    );
  }

  const product = products.find((p) => p.id === productId);
  return (
    <form className="card order-form" onSubmit={submit} noValidate>
      <h2>Commander</h2>

      <div className="products" role="radiogroup" aria-label="Produit">
        {products.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === productId} className={p.id === productId ? 'product selected' : 'product'} onClick={() => setProductId(p.id)}>
            <img src={p.imageUrl} alt="" width={72} height={72} />
            <span>{p.name}</span>
            <strong>{formatDA(p.price)}</strong>
          </button>
        ))}
      </div>

      <label>
        Quantité
        <div className="stepper">
          <button type="button" aria-label="Moins" onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
            −
          </button>
          <output>{quantity}</output>
          <button type="button" aria-label="Plus" onClick={() => setQuantity((q) => Math.min(10, q + 1))}>
            +
          </button>
        </div>
      </label>

      <label>
        Nom complet
        <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" maxLength={100} />
      </label>

      <label>
        Téléphone
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          autoComplete="tel"
          placeholder="0661 23 45 67"
          aria-invalid={phone !== '' && !phoneOk}
          className={(phone !== '' && !phoneOk) || error?.code === 'INVALID_PHONE' ? 'invalid' : ''}
        />
        {phone !== '' && !phoneOk && <small className="hint">Numéro mobile algérien : 05, 06 ou 07 suivi de 8 chiffres.</small>}
      </label>

      <label>
        Wilaya
        <select value={wilayaCode} onChange={(e) => setWilayaCode(Number(e.target.value))}>
          {WILAYAS.map((w) => (
            <option key={w.code} value={w.code}>
              {String(w.code).padStart(2, '0')} · {w.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="delivery">
        <legend>Livraison</legend>
        {(['home', 'desk'] as const).map((t) => (
          <label key={t} className="radio">
            <input type="radio" name="deliveryType" checked={deliveryType === t} onChange={() => setDeliveryType(t)} />
            {t === 'home' ? 'À domicile' : 'Au bureau du livreur'}
          </label>
        ))}
      </fieldset>

      <label>
        Adresse
        <input value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" maxLength={300} />
      </label>

      <div className="summary" aria-live="polite">
        {product && (
          <p>
            {product.name} × {quantity} <span>{formatDA(product.price * quantity)}</span>
          </p>
        )}
        {quote.status === 'loading' && <p className="muted">Calcul de la livraison…</p>}
        {quote.status === 'error' && <p className="error">{quote.message}</p>}
        {quote.status === 'ready' && !best && <p className="error">Pas de livraison disponible ici avec ce mode. Essayez l'autre mode.</p>}
        {best && (
          <>
            <p>
              Livraison ({best.courierName}) <span>{formatDA(best.price)}</span>
            </p>
            <p className="total">
              Total à la livraison <span>{formatDA((quote.status === 'ready' ? quote.data.subtotal : 0) + best.price)}</span>
            </p>
          </>
        )}
      </div>

      {error && <p className="error" role="alert">{error.message}</p>}
      <button type="submit" className="primary" disabled={!canSubmit}>
        {submitting ? 'Envoi…' : 'Commander, paiement à la livraison'}
      </button>
    </form>
  );
}
