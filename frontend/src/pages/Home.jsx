import { useMemo, useState } from 'react';
import { Search, Sparkles, ShieldCheck, Zap, SlidersHorizontal } from 'lucide-react';
import api from '../lib/api';
import { useAsync, useDebounced } from '../lib/hooks';
import ProductCard from '../components/ProductCard';
import { Empty, ErrorBox, Skeleton } from '../components/ui';

const SORTS = [
  { v: 'newest', l: 'Nouveautés' },
  { v: 'price_asc', l: 'Prix croissant' },
  { v: 'price_desc', l: 'Prix décroissant' },
  { v: 'rating', l: 'Mieux notés' },
  { v: 'name', l: 'Nom (A-Z)' },
];

export default function Home() {
  const [q, setQ] = useState('');
  const [brands, setBrands] = useState([]);
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState('newest');
  const dq = useDebounced(q);

  const brandList = useAsync(() => api.get('/products/brands'), []);
  const brandKey = brands.join(',');
  const list = useAsync(
    () => api.get('/products', { params: { q: dq, brand: brandKey, inStock: inStock || undefined, sort } }),
    [dq, brandKey, inStock, sort]
  );

  const toggleBrand = (b) => setBrands((cur) => (cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b]));
  const reset = () => {
    setQ('');
    setBrands([]);
    setInStock(false);
    setSort('newest');
  };
  const hasFilters = q || brands.length || inStock;
  const totalModels = useMemo(() => (brandList.data || []).reduce((s, b) => s + b.count, 0), [brandList.data]);

  return (
    <>
      <section className="hero">
        <div className="container hero-in">
          <span className="hero-pill">
            <Sparkles size={14} /> Nouvelle collection disponible
          </span>
          <h1>
            Le smartphone qu'il vous faut,
            <br />
            <em>au meilleur moment.</em>
          </h1>
          <p>Comparez les derniers modèles, consultez le stock en temps réel et trouvez votre couleur et votre capacité en quelques secondes.</p>
          <div className="hero-search">
            <Search size={20} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un modèle, une marque, une fonction…" aria-label="Rechercher" />
          </div>
          <div className="hero-stats">
            <span>
              <b>{totalModels || '—'}</b> modèles
            </span>
            <span>
              <b>{brandList.data?.length || '—'}</b> marques
            </span>
            <span>
              <Zap size={15} /> Stock en temps réel
            </span>
            <span>
              <ShieldCheck size={15} /> Modèles neufs
            </span>
          </div>
        </div>
      </section>

      <section className="container shop">
        <div className="filters">
          <div className="chips">
            {(brandList.data || []).map((b) => (
              <button key={b.brand} className={`chip ${brands.includes(b.brand) ? 'on' : ''}`} onClick={() => toggleBrand(b.brand)}>
                {b.brand}
              </button>
            ))}
          </div>
          <div className="filters-right">
            <label className="toggle">
              <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
              <span className="toggle-ui" />
              En stock
            </label>
            <div className="select-wrap">
              <SlidersHorizontal size={15} />
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier">
                {SORTS.map((s) => (
                  <option key={s.v} value={s.v}>
                    {s.l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="result-line">
          <span>{list.data ? `${list.data.length} téléphone${list.data.length > 1 ? 's' : ''}` : ' '}</span>
          {hasFilters && (
            <button className="link-btn" onClick={reset}>
              Réinitialiser les filtres
            </button>
          )}
        </div>

        {list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.data ? (
          <div className="pgrid">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} h={340} r={20} />
            ))}
          </div>
        ) : list.data.length === 0 ? (
          <Empty title="Aucun téléphone trouvé" text="Essayez un autre mot-clé ou retirez un filtre." action={<button className="btn btn-soft" onClick={reset}>Tout afficher</button>} />
        ) : (
          <div className="pgrid">
            {list.data.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
