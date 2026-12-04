import { API_ORIGIN } from './api';

const CURRENCY = process.env.REACT_APP_CURRENCY || 'USD';
const money0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 });

export const SHOP = {
  name: process.env.REACT_APP_SHOP_NAME || 'Mobyra Store',
  phone: process.env.REACT_APP_SHOP_PHONE || '',
  address: process.env.REACT_APP_SHOP_ADDRESS || '',
};

export const LOW_STOCK = 3;
export const PAYMENTS = { cash: 'Espèces', card: 'Carte', transfer: 'Virement' };

export const money = (n, decimals = false) => (decimals ? money2 : money0).format(n || 0);
export const num = (n) => new Intl.NumberFormat('fr-FR').format(n || 0);

export const dateTime = (iso) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const dayLabel = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

export const imgUrl = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `${API_ORIGIN}${u}`);

export const totalStock = (p) => (p.variants || []).reduce((s, v) => s + (v.stock || 0), 0);

export function stockState(n) {
  if (n <= 0) return { key: 'out', label: 'Rupture', cls: 'badge-bad' };
  if (n <= LOW_STOCK) return { key: 'low', label: `Plus que ${n}`, cls: 'badge-warn' };
  return { key: 'ok', label: 'En stock', cls: 'badge-ok' };
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers, ...rows].map((r) => r.map(esc).join(';'));
  downloadBlob(filename, new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
}
