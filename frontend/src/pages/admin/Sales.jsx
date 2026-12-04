import { useState } from 'react';
import { Ban, Download, Eye, Search } from 'lucide-react';
import api from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { PAYMENTS, dateTime, downloadBlob, money } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import Receipt from '../../components/Receipt';
import { Confirm } from '../../components/Modal';
import { Empty, ErrorBox, Skeleton } from '../../components/ui';
import NewSale from './NewSale';

const PAGE = 12;

export default function Sales() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [receipt, setReceipt] = useState(null);
  const [toCancel, setToCancel] = useState(null);
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q, 300);

  const params = { q: dq || undefined, start: start || undefined, end: end || undefined, status: status || undefined };
  const list = useAsync(() => api.get('/sales', { params: { ...params, limit: PAGE, skip: page * PAGE } }), [dq, start, end, status, page]);
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE)) : 1;

  const exportCsv = async () => {
    try {
      const blob = await api.get('/sales/export.csv', { params, responseType: 'blob' });
      downloadBlob('ventes-mobyra.csv', blob);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await api.post(`/sales/${toCancel.id}/cancel`);
      toast.success(`Vente ${toCancel.number} annulée, stock remis à jour`);
      setToCancel(null);
      list.reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resetPage = (fn) => (e) => {
    fn(e.target.value);
    setPage(0);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ventes</h1>
          <p className="muted">Encaissez une vente et consultez votre historique.</p>
        </div>
      </div>

      <NewSale
        onCreated={(sale) => {
          setPage(0);
          list.reload();
          setReceipt(sale);
        }}
      />

      <section className="card flush mt-lg">
        <div className="card-head pad-x">
          <h2>Historique</h2>
          <button className="btn btn-soft btn-sm" onClick={exportCsv}>
            <Download size={15} /> Exporter CSV
          </button>
        </div>
        <div className="toolbar pad-x">
          <div className="search-box">
            <Search size={17} />
            <input value={q} onChange={resetPage(setQ)} placeholder="N° de vente, client, modèle…" aria-label="Rechercher" />
          </div>
          <label className="date-field">
            Du <input type="date" className="input" value={start} onChange={resetPage(setStart)} />
          </label>
          <label className="date-field">
            Au <input type="date" className="input" value={end} onChange={resetPage(setEnd)} />
          </label>
          <select className="select" value={status} onChange={resetPage(setStatus)} aria-label="Statut">
            <option value="">Tous les statuts</option>
            <option value="completed">Validées</option>
            <option value="cancelled">Annulées</option>
          </select>
        </div>

        {list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <div className="pad"><Skeleton h={240} /></div>
        ) : list.data.items.length === 0 ? (
          <Empty title="Aucune vente" text="Modifiez vos filtres ou enregistrez une première vente." />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>N°</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Articles</th>
                    <th>Paiement</th>
                    <th className="r">Total</th>
                    <th>Statut</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((s) => (
                    <tr key={s.id} className={s.status === 'cancelled' ? 'is-cancelled' : ''}>
                      <td>
                        <strong>{s.number}</strong>
                      </td>
                      <td className="muted">{dateTime(s.created_at)}</td>
                      <td>{s.customer_name || 'Client comptoir'}</td>
                      <td className="items-cell">{s.items.map((l) => `${l.quantity}× ${l.name}`).join(', ')}</td>
                      <td>{PAYMENTS[s.payment_method]}</td>
                      <td className="r">
                        <strong>{money(s.total, true)}</strong>
                      </td>
                      <td>{s.status === 'cancelled' ? <span className="badge badge-bad">Annulée</span> : <span className="badge badge-ok">Validée</span>}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-ghost btn-icon" onClick={() => setReceipt(s)} title="Voir le reçu" aria-label="Voir le reçu">
                            <Eye size={17} />
                          </button>
                          {s.status === 'completed' && (
                            <button className="btn btn-ghost btn-icon danger" onClick={() => setToCancel(s)} title="Annuler la vente" aria-label="Annuler la vente">
                              <Ban size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager pad-x">
              <span className="muted">
                {list.data.total} vente{list.data.total > 1 ? 's' : ''}
              </span>
              <div>
                <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  ← Précédent
                </button>
                <span className="pager-n">
                  {page + 1} / {pages}
                </span>
                <button className="btn btn-ghost btn-sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                  Suivant →
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
      {toCancel && (
        <Confirm
          danger
          busy={busy}
          title={`Annuler la vente ${toCancel.number} ?`}
          message="Les articles seront remis en stock et la vente sera exclue des statistiques."
          confirmLabel="Annuler la vente"
          onConfirm={cancel}
          onClose={() => setToCancel(null)}
        />
      )}
    </>
  );
}
