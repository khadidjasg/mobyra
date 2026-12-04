import { Star, Loader2, SearchX, AlertTriangle } from 'lucide-react';
import { stockState } from '../lib/format';

export function Stars({ value = 0 }) {
  return (
    <span className="stars" title={`${value} / 5`}>
      <Star size={14} fill="currentColor" strokeWidth={0} />
      <b>{Number(value).toFixed(1)}</b>
    </span>
  );
}

export function StockBadge({ stock }) {
  const s = stockState(stock);
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

export function Spinner({ label = 'Chargement…' }) {
  return (
    <div className="center-box">
      <Loader2 className="spin" size={26} />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ title = 'Aucun résultat', text, action }) {
  return (
    <div className="empty">
      <SearchX size={34} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="empty empty-error">
      <AlertTriangle size={34} />
      <h3>Une erreur est survenue</h3>
      <p>{error?.message || 'Veuillez réessayer.'}</p>
      {onRetry && (
        <button className="btn btn-soft" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export const Skeleton = ({ h = 16, w = '100%', r = 8 }) => (
  <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} />
);

export function ProductImage({ src, alt, className = '' }) {
  return src ? (
    <img src={src} alt={alt} className={className} loading="lazy" />
  ) : (
    <div className={`img-fallback ${className}`}>
      <span>📱</span>
    </div>
  );
}
