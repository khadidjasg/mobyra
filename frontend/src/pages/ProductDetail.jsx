import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Phone } from 'lucide-react';
import api from '../lib/api';
import { useAsync } from '../lib/hooks';
import { SHOP, imgUrl, money, stockState, totalStock } from '../lib/format';
import { useToast } from '../context/ToastContext';
import ProductCard from '../components/ProductCard';
import { ErrorBox, ProductImage, Spinner, Stars, StockBadge } from '../components/ui';

export default function ProductDetail() {
  const { id } = useParams();
  const toast = useToast();
  const { data: p, loading, error, reload } = useAsync(() => api.get(`/products/${id}`), [id]);
  const similar = useAsync(() => (p ? api.get('/products', { params: { brand: p.brand } }) : Promise.resolve([])), [p?.brand]);
  const [color, setColor] = useState('');
  const [storage, setStorage] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    setColor('');
    setStorage('');
  }, [id]);

  const colors = useMemo(() => (p ? [...new Map(p.variants.map((v) => [v.color, v.colorHex])).entries()] : []), [p]);
  const activeColor = color || colors[0]?.[0];
  const storages = useMemo(() => (p ? p.variants.filter((v) => v.color === activeColor) : []), [p, activeColor]);
  const activeStorage = storages.find((v) => v.storage === storage) || storages[0];

  if (loading && !p) return <Spinner />;
  if (error) return <div className="container"><ErrorBox error={error} onRetry={reload} /></div>;

  const state = stockState(activeStorage?.stock ?? 0);
  const message = `Bonjour, je suis intéressé(e) par le ${p.name} (${activeColor}, ${activeStorage?.storage}).`;
  const phoneDigits = SHOP.phone.replace(/\D/g, '');
  const others = (similar.data || []).filter((x) => x.id !== p.id).slice(0, 4);

  return (
    <div className="container detail">
      <Link to="/" className="back">
        <ArrowLeft size={16} /> Retour à la boutique
      </Link>

      <div className="detail-grid">
        <div className="detail-media">
          <ProductImage src={imgUrl(p.image_url)} alt={p.name} />
        </div>

        <div className="detail-info">
          <span className="pcard-brand">{p.brand}</span>
          <h1>{p.name}</h1>
          <div className="detail-meta">
            <Stars value={p.rating} />
            <StockBadge stock={totalStock(p)} />
          </div>
          <div className="detail-price">{money(p.price)}</div>
          <p className="detail-desc">{p.description}</p>

          <div className="opt">
            <span className="label">Couleur — {activeColor}</span>
            <div className="swatches">
              {colors.map(([name, hex]) => (
                <button key={name} className={`swatch-btn ${name === activeColor ? 'on' : ''}`} onClick={() => { setColor(name); setStorage(''); }} title={name} aria-label={name}>
                  <i style={{ background: hex }} />
                </button>
              ))}
            </div>
          </div>

          <div className="opt">
            <span className="label">Capacité</span>
            <div className="chips">
              {storages.map((v) => (
                <button key={v.storage} className={`chip ${v.storage === activeStorage?.storage ? 'on' : ''} ${v.stock <= 0 ? 'dim' : ''}`} onClick={() => setStorage(v.storage)}>
                  {v.storage}
                </button>
              ))}
            </div>
            <span className={`badge ${state.cls} mt`}>{state.label}</span>
          </div>

          <div className="detail-actions">
            {phoneDigits ? (
              <a className="btn btn-primary btn-lg" href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                <MessageCircle size={18} /> Réserver sur WhatsApp
              </a>
            ) : (
              <button className="btn btn-primary btn-lg" onClick={() => toast.info('Passez en boutique pour réserver ce modèle.')}>
                Réserver ce modèle
              </button>
            )}
            {phoneDigits && (
              <a className="btn btn-soft btn-lg" href={`tel:+${phoneDigits}`}>
                <Phone size={18} /> Appeler
              </a>
            )}
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <section className="similar">
          <h2>Dans la même marque</h2>
          <div className="pgrid">
            {others.map((x) => (
              <ProductCard key={x.id} product={x} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
