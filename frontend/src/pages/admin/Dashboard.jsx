import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Wallet, TrendingUp, TrendingDown, ShoppingCart, Boxes, AlertTriangle, Plus, PackagePlus } from 'lucide-react';
import api from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { dayLabel, dateTime, imgUrl, money, num } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StockModal from '../../components/StockModal';
import Receipt from '../../components/Receipt';
import { Empty, ErrorBox, ProductImage, Skeleton } from '../../components/ui';

function Kpi({ icon: Icon, label, value, sub, tone = '' }) {
  return (
    <div className={`kpi ${tone}`}>
      <span className="kpi-icon">
        <Icon size={20} />
      </span>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      {sub && <small className="kpi-sub">{sub}</small>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [stockProduct, setStockProduct] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const overview = useAsync(() => api.get('/analytics/overview'), []);
  const revenue = useAsync(() => api.get('/analytics/revenue', { params: { days } }), [days]);
  const top = useAsync(() => api.get('/analytics/top-products', { params: { days: 30, limit: 5 } }), []);
  const low = useAsync(() => api.get('/analytics/low-stock'), []);
  const recent = useAsync(() => api.get('/sales', { params: { limit: 6 } }), []);

  const o = overview.data;
  const delta = o && o.previous30.revenue > 0 ? ((o.last30.revenue - o.previous30.revenue) / o.previous30.revenue) * 100 : null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const maxUnits = Math.max(1, ...(top.data || []).map((t) => t.units));

  const openStock = async (id) => {
    try {
      setStockProduct(await api.get(`/products/${id}`));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const refreshStock = () => {
    overview.reload();
    low.reload();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>
            {greeting}, {user} 👋
          </h1>
          <p className="muted">Voici l'activité de votre boutique.</p>
        </div>
        <Link to="/admin/sales" className="btn btn-primary">
          <Plus size={17} /> Nouvelle vente
        </Link>
      </div>

      {overview.error ? (
        <ErrorBox error={overview.error} onRetry={overview.reload} />
      ) : (
        <div className="kpis">
          {!o ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={128} r={18} />)
          ) : (
            <>
              <Kpi
                icon={Wallet}
                label="Chiffre d'affaires · 30 j"
                value={money(o.last30.revenue)}
                sub={
                  delta === null ? (
                    `Aujourd'hui : ${money(o.today.revenue)}`
                  ) : (
                    <span className={delta >= 0 ? 'up' : 'down'}>
                      {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {delta >= 0 ? '+' : ''}
                      {delta.toFixed(1)} % vs 30 j précédents
                    </span>
                  )
                }
              />
              <Kpi icon={TrendingUp} label="Bénéfice · 30 j" value={money(o.last30.profit)} sub={o.last30.revenue ? `Marge ${((o.last30.profit / o.last30.revenue) * 100).toFixed(0)} %` : '—'} tone="green" />
              <Kpi icon={ShoppingCart} label="Ventes · 30 j" value={num(o.last30.count)} sub={`${num(o.last30.items)} articles · ${o.today.count} aujourd'hui`} tone="violet" />
              <Kpi icon={Boxes} label="Valeur du stock" value={money(o.stockValue)} sub={`${num(o.units)} unités · ${o.products} modèles`} tone="amber" />
            </>
          )}
        </div>
      )}

      <div className="dash-grid">
        <section className="card span-chart">
          <div className="card-head">
            <h2>Chiffre d'affaires</h2>
            <div className="seg">
              {[7, 30, 90].map((d) => (
                <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
                  {d} j
                </button>
              ))}
            </div>
          </div>
          {revenue.error ? (
            <ErrorBox error={revenue.error} onRetry={revenue.reload} />
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={revenue.data || []} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF6B8A" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#FF6B8A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADFD7" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fontSize: 12, fill: '#8A7A74' }} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis tick={{ fontSize: 12, fill: '#8A7A74' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={(v) => [money(v), "Chiffre d'affaires"]} labelFormatter={dayLabel} contentStyle={{ borderRadius: 12, border: '1px solid #EADFD7' }} />
                  <Area type="monotone" dataKey="revenue" stroke="#FF6B8A" strokeWidth={2.5} fill="url(#revFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Meilleures ventes</h2>
            <small className="muted">30 derniers jours</small>
          </div>
          {!top.data ? (
            <Skeleton h={180} />
          ) : top.data.length === 0 ? (
            <Empty title="Pas encore de ventes" />
          ) : (
            <ol className="rank">
              {top.data.map((t, i) => (
                <li key={t.name}>
                  <span className="rank-n">{i + 1}</span>
                  <div className="rank-body">
                    <div className="rank-line">
                      <strong>{t.name}</strong>
                      <span>{t.units} u.</span>
                    </div>
                    <div className="bar">
                      <i style={{ width: `${(t.units / maxUnits) * 100}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>
              <AlertTriangle size={17} /> Alertes de stock
            </h2>
            {o && <small className="muted">{o.outOfStock} en rupture · {o.lowStock} bas</small>}
          </div>
          {!low.data ? (
            <Skeleton h={180} />
          ) : low.data.length === 0 ? (
            <Empty title="Tout est en ordre" text="Aucun stock critique." />
          ) : (
            <ul className="alerts">
              {low.data.slice(0, 6).map((a) => (
                <li key={`${a.id}${a.color}${a.storage}`}>
                  <ProductImage src={imgUrl(a.image_url)} alt={a.name} />
                  <div>
                    <strong>{a.name}</strong>
                    <small>
                      {a.color} · {a.storage}
                    </small>
                  </div>
                  <span className={`badge ${a.stock === 0 ? 'badge-bad' : 'badge-warn'}`}>{a.stock === 0 ? 'Rupture' : `${a.stock} restant${a.stock > 1 ? 's' : ''}`}</span>
                  <button className="btn btn-soft btn-icon" onClick={() => openStock(a.id)} title="Réapprovisionner" aria-label="Réapprovisionner">
                    <PackagePlus size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card span-wide">
          <div className="card-head">
            <h2>Dernières ventes</h2>
            <Link to="/admin/sales" className="link-btn">
              Tout voir →
            </Link>
          </div>
          {!recent.data ? (
            <Skeleton h={120} />
          ) : recent.data.items.length === 0 ? (
            <Empty title="Aucune vente pour le moment" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {recent.data.items.map((s) => (
                    <tr key={s.id} className="clickable" onClick={() => setReceipt(s)}>
                      <td>
                        <strong>{s.number}</strong>
                      </td>
                      <td className="muted">{dateTime(s.created_at)}</td>
                      <td>{s.customer_name || 'Client comptoir'}</td>
                      <td className="muted">{s.items_count} article{s.items_count > 1 ? 's' : ''}</td>
                      <td className="r">
                        <strong>{money(s.total, true)}</strong>
                      </td>
                      <td>{s.status === 'cancelled' ? <span className="badge badge-bad">Annulée</span> : <span className="badge badge-ok">Validée</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {stockProduct && <StockModal product={stockProduct} onClose={() => setStockProduct(null)} onChanged={refreshStock} />}
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
