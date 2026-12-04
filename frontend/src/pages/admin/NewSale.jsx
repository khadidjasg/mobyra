import { useMemo, useState } from 'react';
import { Banknote, CreditCard, Landmark, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { money } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { ErrorBox } from '../../components/ui';

const METHODS = [
  { v: 'cash', l: 'Espèces', icon: Banknote },
  { v: 'card', l: 'Carte', icon: CreditCard },
  { v: 'transfer', l: 'Virement', icon: Landmark },
];

export default function NewSale({ onCreated }) {
  const toast = useToast();
  const { data, error, reload } = useAsync(() => api.get('/products', { params: { sort: 'name' } }), []);
  const [filter, setFilter] = useState('');
  const [productId, setProductId] = useState('');
  const [variantIdx, setVariantIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState('');
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState('');
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const available = useMemo(
    () => (data || []).filter((p) => p.variants.some((v) => v.stock > 0) && `${p.name} ${p.brand}`.toLowerCase().includes(filter.trim().toLowerCase())),
    [data, filter]
  );
  const product = (data || []).find((p) => p.id === productId);
  const variants = product ? product.variants.filter((v) => v.stock > 0) : [];
  const variant = variants[variantIdx];
  const inCart = (pid, v) => cart.filter((l) => l.product.id === pid && l.variant.color === v.color && l.variant.storage === v.storage).reduce((s, l) => s + l.quantity, 0);
  const remaining = variant ? variant.stock - inCart(product.id, variant) : 0;
  const total = cart.reduce((s, l) => s + l.unit_price * l.quantity, 0);

  const pick = (id) => {
    const p = (data || []).find((x) => x.id === id);
    setProductId(id);
    setVariantIdx(0);
    setQty(1);
    setPrice(p ? String(p.price) : '');
  };

  const addLine = () => {
    const quantity = Number(qty);
    const unit = Number(price);
    if (!product || !variant) return;
    if (!(quantity >= 1) || quantity > remaining) return toast.error(`Quantité invalide (disponible : ${remaining}).`);
    if (!(unit > 0)) return toast.error('Prix invalide.');
    setCart((c) => {
      const i = c.findIndex((l) => l.product.id === product.id && l.variant.color === variant.color && l.variant.storage === variant.storage && l.unit_price === unit);
      if (i >= 0) return c.map((l, idx) => (idx === i ? { ...l, quantity: l.quantity + quantity } : l));
      return [...c, { product, variant, quantity, unit_price: unit }];
    });
    setQty(1);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const sale = await api.post('/sales', {
        items: cart.map((l) => ({ product_id: l.product.id, color: l.variant.color, storage: l.variant.storage, quantity: l.quantity, unit_price: l.unit_price })),
        customer_name: customer,
        payment_method: method,
        note,
      });
      toast.success(`Vente ${sale.number} enregistrée`);
      setCart([]);
      setCustomer('');
      setNote('');
      setProductId('');
      setPrice('');
      reload();
      onCreated(sale);
    } catch (e) {
      toast.error(e.message);
      reload();
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <section className="card pos">
      <div className="card-head">
        <h2>
          <ShoppingCart size={18} /> Nouvelle vente
        </h2>
      </div>

      <div className="pos-grid">
        <div className="pos-pick">
          <label className="field">
            <span className="label">1 · Choisir un téléphone</span>
            <input className="input" placeholder="Filtrer par nom ou marque…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
          <div className="pick-list" role="listbox">
            {available.length === 0 && <p className="muted pad">Aucun modèle disponible.</p>}
            {available.map((p) => (
              <button key={p.id} type="button" className={`pick-item ${p.id === productId ? 'on' : ''}`} onClick={() => pick(p.id)}>
                <span>
                  <strong>{p.name}</strong>
                  <small>{p.brand}</small>
                </span>
                <b>{money(p.price)}</b>
              </button>
            ))}
          </div>

          {product && (
            <div className="pos-variant">
              <span className="label">2 · Variante, quantité et prix</span>
              <div className="chips">
                {variants.map((v, i) => (
                  <button key={`${v.color}${v.storage}`} type="button" className={`chip ${i === variantIdx ? 'on' : ''}`} onClick={() => { setVariantIdx(i); setQty(1); }}>
                    <i className="dot" style={{ background: v.colorHex }} /> {v.color} · {v.storage} <small>({v.stock})</small>
                  </button>
                ))}
              </div>
              <div className="row-3 mt">
                <label className="field">
                  <span className="label">Quantité</span>
                  <input className="input" type="number" min="1" max={remaining} value={qty} onChange={(e) => setQty(e.target.value)} />
                </label>
                <label className="field">
                  <span className="label">Prix unitaire</span>
                  <input className="input" type="number" min="1" step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
                </label>
                <button type="button" className="btn btn-soft self-end" onClick={addLine} disabled={remaining <= 0}>
                  <Plus size={16} /> Ajouter
                </button>
              </div>
              <small className="muted">Disponible : {remaining}</small>
            </div>
          )}
        </div>

        <div className="pos-cart">
          <span className="label">Panier</span>
          {cart.length === 0 ? (
            <p className="muted pad">Le panier est vide.</p>
          ) : (
            <ul className="cart">
              {cart.map((l, i) => (
                <li key={i}>
                  <div>
                    <strong>{l.product.name}</strong>
                    <small>
                      {l.variant.color} · {l.variant.storage} — {l.quantity} × {money(l.unit_price)}
                    </small>
                  </div>
                  <b>{money(l.quantity * l.unit_price)}</b>
                  <button className="btn btn-ghost btn-icon" onClick={() => setCart((c) => c.filter((_, idx) => idx !== i))} aria-label="Retirer">
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <label className="field">
            <span className="label">Client (optionnel)</span>
            <input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} maxLength={80} placeholder="Client comptoir" />
          </label>
          <div className="field">
            <span className="label">Paiement</span>
            <div className="seg seg-full">
              {METHODS.map(({ v, l, icon: Icon }) => (
                <button key={v} type="button" className={method === v ? 'on' : ''} onClick={() => setMethod(v)}>
                  <Icon size={15} /> {l}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span className="label">Note (optionnel)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </label>

          <div className="cart-total">
            <span>Total</span>
            <strong>{money(total, true)}</strong>
          </div>
          <button className="btn btn-primary btn-lg btn-block" disabled={!cart.length || busy} onClick={submit}>
            {busy ? 'Enregistrement…' : 'Encaisser la vente'}
          </button>
        </div>
      </div>
    </section>
  );
}
