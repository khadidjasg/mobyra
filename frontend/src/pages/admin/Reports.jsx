import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { PAYMENTS, dayLabel, money, num } from '../../lib/format';
import { Empty, ErrorBox, Skeleton } from '../../components/ui';

const COLORS = ['#FF6B8A', '#7C5CF6', '#FFB199', '#2FA37B', '#E8A33D', '#4A90D9', '#B39188', '#241C1A'];
const TICK = { fontSize: 12, fill: '#8A7A74' };
const TIP = { borderRadius: 12, border: '1px solid #EADFD7' };
const short = (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v);

function Card({ title, sub, children, wide }) {
  return (
    <section className={`card ${wide ? 'span-wide' : ''}`}>
      <div className="card-head">
        <h2>{title}</h2>
        {sub && <small className="muted">{sub}</small>}
      </div>
      {children}
    </section>
  );
}

export default function Reports() {
  const [days, setDays] = useState(30);
  const revenue = useAsync(() => api.get('/analytics/revenue', { params: { days } }), [days]);
  const top = useAsync(() => api.get('/analytics/top-products', { params: { days, limit: 8 } }), [days]);
  const brands = useAsync(() => api.get('/analytics/brands', { params: { days } }), [days]);
  const pay = useAsync(() => api.get('/analytics/payments', { params: { days } }), [days]);

  const sums = useMemo(() => {
    const r = revenue.data || [];
    const rev = r.reduce((s, d) => s + d.revenue, 0);
    const profit = r.reduce((s, d) => s + d.profit, 0);
    const count = r.reduce((s, d) => s + d.count, 0);
    return { rev, profit, count, basket: count ? rev / count : 0, margin: rev ? (profit / rev) * 100 : 0 };
  }, [revenue.data]);

  const payData = (pay.data || []).map((p) => ({ ...p, name: PAYMENTS[p.method] || p.method }));
  const firstError = revenue.error || top.error || brands.error || pay.error;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rapports</h1>
          <p className="muted">Analysez vos performances commerciales.</p>
        </div>
        <div className="seg">
          {[7, 30, 90, 365].map((d) => (
            <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
              {d === 365 ? '1 an' : `${d} j`}
            </button>
          ))}
        </div>
      </div>

      {firstError && <ErrorBox error={firstError} onRetry={() => { revenue.reload(); top.reload(); brands.reload(); pay.reload(); }} />}

      <div className="kpis kpis-5">
        <div className="kpi"><span className="kpi-label">Chiffre d'affaires</span><strong className="kpi-value">{money(sums.rev)}</strong></div>
        <div className="kpi green"><span className="kpi-label">Bénéfice</span><strong className="kpi-value">{money(sums.profit)}</strong></div>
        <div className="kpi violet"><span className="kpi-label">Ventes</span><strong className="kpi-value">{num(sums.count)}</strong></div>
        <div className="kpi amber"><span className="kpi-label">Panier moyen</span><strong className="kpi-value">{money(sums.basket)}</strong></div>
        <div className="kpi"><span className="kpi-label">Marge</span><strong className="kpi-value">{sums.margin.toFixed(0)} %</strong></div>
      </div>

      <div className="dash-grid reports">
        <Card title="Chiffre d'affaires et bénéfice" wide>
          {!revenue.data ? (
            <Skeleton h={300} />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={revenue.data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EADFD7" vertical={false} />
                <XAxis dataKey="date" tickFormatter={dayLabel} tick={TICK} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tick={TICK} tickLine={false} axisLine={false} width={50} tickFormatter={short} />
                <Tooltip formatter={(v, n) => [money(v), n]} labelFormatter={dayLabel} contentStyle={TIP} />
                <Legend />
                <Bar dataKey="revenue" name="Chiffre d'affaires" fill="#FFB199" radius={[5, 5, 0, 0]} />
                <Line type="monotone" dataKey="profit" name="Bénéfice" stroke="#7C5CF6" strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Modèles les plus vendus" sub="en unités">
          {!top.data ? (
            <Skeleton h={300} />
          ) : top.data.length === 0 ? (
            <Empty title="Pas de ventes sur la période" />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={top.data} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EADFD7" horizontal={false} />
                <XAxis type="number" tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={TICK} tickLine={false} axisLine={false} width={130} />
                <Tooltip formatter={(v) => [v, 'Unités']} contentStyle={TIP} />
                <Bar dataKey="units" fill="#FF6B8A" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Ventes par marque" sub="chiffre d'affaires">
          {!brands.data ? (
            <Skeleton h={300} />
          ) : brands.data.sales.length === 0 ? (
            <Empty title="Pas de ventes sur la période" />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={brands.data.sales} dataKey="revenue" nameKey="brand" innerRadius={62} outerRadius={105} paddingAngle={2}>
                  {brands.data.sales.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => money(v)} contentStyle={TIP} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Valeur du stock par marque" sub="au prix de vente">
          {!brands.data ? (
            <Skeleton h={280} />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={brands.data.stock} margin={{ top: 10, right: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EADFD7" vertical={false} />
                <XAxis dataKey="brand" tick={TICK} tickLine={false} axisLine={false} />
                <YAxis tick={TICK} tickLine={false} axisLine={false} width={50} tickFormatter={short} />
                <Tooltip formatter={(v) => [money(v), 'Valeur']} contentStyle={TIP} />
                <Bar dataKey="value" fill="#7C5CF6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Moyens de paiement" sub="part du chiffre d'affaires">
          {!pay.data ? (
            <Skeleton h={280} />
          ) : payData.length === 0 ? (
            <Empty title="Pas de ventes sur la période" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={payData} dataKey="total" nameKey="name" outerRadius={100} paddingAngle={2}>
                  {payData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => money(v)} contentStyle={TIP} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>
    </>
  );
}
