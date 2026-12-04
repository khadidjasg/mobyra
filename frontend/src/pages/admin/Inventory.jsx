import { useMemo, useState } from 'react';
import { Plus, Search, Download, Pencil, PackagePlus, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { LOW_STOCK, downloadCsv, imgUrl, money, totalStock } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import ProductForm from '../../components/ProductForm';
import StockModal from '../../components/StockModal';
import { Confirm } from '../../components/Modal';
import { Empty, ErrorBox, ProductImage, Skeleton } from '../../components/ui';

export default function Inventory() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => api.get('/products', { params: { sort: 'name' } }), []);
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const [level, setLevel] = useState('all');
  const [form, setForm] = useState(null); // null | 'new' | product
  const [stock, setStock] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q, 200);

  const brands = useMemo(() => [...new Set((data || []).map((p) => p.brand))].sort(), [data]);

  const rows = useMemo(() => {
    const term = dq.trim().toLowerCase();
    return (data || []).filter((p) => {
      if (term && !`${p.name} ${p.brand}`.toLowerCase().includes(term)) return false;
      if (brand && p.brand !== brand) return false;
      if (level === 'out' && !p.variants.some((v) => v.stock <= 0)) return false;
      if (level === 'low' && !p.variants.some((v) => v.stock > 0 && v.stock <= LOW_STOCK)) return false;
      return true;
    });
  }, [data, dq, brand, level]);

  const exportCsv = () =>
    downloadCsv(
      'inventaire-mobyra.csv',
      ['Modèle', 'Marque', 'Prix de vente', "Prix d'achat", 'Stock total', 'Variantes'],
      rows.map((p) => [p.name, p.brand, p.price, p.cost ?? 0, totalStock(p), p.variants.map((v) => `${v.color} ${v.storage}: ${v.stock}`).join(' | ')])
    );

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await api.delete(`/products/${toDelete.id}`);
      toast.success(`${toDelete.name} supprimé`);
      setToDelete(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Inventaire</h1>
          <p className="muted">{data ? `${data.length} modèles au catalogue` : 'Gérez vos modèles et vos stocks.'}</p>
        </div>
        <div className="head-actions">
          <button className="btn btn-soft" onClick={exportCsv} disabled={!rows.length}>
            <Download size={16} /> Exporter
          </button>
          <button className="btn btn-primary" onClick={() => setForm('new')}>
            <Plus size={17} /> Ajouter
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un modèle ou une marque…" aria-label="Rechercher" />
        </div>
        <select className="select" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Marque">
          <option value="">Toutes les marques</option>
          {brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <div className="seg">
          {[
            ['all', 'Tous'],
            ['low', 'Stock bas'],
            ['out', 'Rupture'],
          ].map(([v, l]) => (
            <button key={v} className={level === v ? 'on' : ''} onClick={() => setLevel(v)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton h={320} r={18} />
      ) : rows.length === 0 ? (
        <Empty title="Aucun modèle" text="Modifiez vos filtres ou ajoutez un téléphone." />
      ) : (
        <div className="card flush">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Modèle</th>
                  <th className="r">Prix</th>
                  <th className="r">Marge</th>
                  <th>Variantes</th>
                  <th className="r">Stock</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const t = totalStock(p);
                  const margin = p.cost ? ((p.price - p.cost) / p.price) * 100 : null;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="prod-cell">
                          <ProductImage src={imgUrl(p.image_url)} alt={p.name} />
                          <div>
                            <strong>{p.name}</strong>
                            <small>{p.brand}</small>
                          </div>
                        </div>
                      </td>
                      <td className="r">
                        <strong>{money(p.price)}</strong>
                        {p.cost > 0 && <small className="block muted">Achat {money(p.cost)}</small>}
                      </td>
                      <td className="r">{margin === null ? '—' : `${margin.toFixed(0)} %`}</td>
                      <td>
                        <div className="vchips">
                          {p.variants.map((v) => (
                            <span key={`${v.color}${v.storage}`} className={`vchip ${v.stock <= 0 ? 'out' : v.stock <= LOW_STOCK ? 'low' : ''}`} title={`${v.color} · ${v.storage}`}>
                              <i style={{ background: v.colorHex }} />
                              {v.storage} · {v.stock}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="r">
                        <span className={`stock-count ${t <= 0 ? 'bad' : t <= LOW_STOCK ? 'warn' : ''}`}>{t}</span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-ghost btn-icon" onClick={() => setStock(p)} title="Gérer le stock" aria-label="Gérer le stock">
                            <PackagePlus size={17} />
                          </button>
                          <button className="btn btn-ghost btn-icon" onClick={() => setForm(p)} title="Modifier" aria-label="Modifier">
                            <Pencil size={17} />
                          </button>
                          <button className="btn btn-ghost btn-icon danger" onClick={() => setToDelete(p)} title="Supprimer" aria-label="Supprimer">
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {form && (
        <ProductForm
          product={form === 'new' ? null : form}
          brands={brands}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            reload();
          }}
        />
      )}
      {stock && <StockModal product={stock} onClose={() => setStock(null)} onChanged={reload} />}
      {toDelete && (
        <Confirm
          danger
          busy={busy}
          title="Supprimer ce téléphone ?"
          message={`« ${toDelete.name} » sera retiré du catalogue. L'historique de vos ventes est conservé.`}
          confirmLabel="Supprimer"
          onConfirm={confirmDelete}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );
}
