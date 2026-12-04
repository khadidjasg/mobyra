import { Printer } from 'lucide-react';
import { SHOP, PAYMENTS, money, dateTime } from '../lib/format';
import Modal from './Modal';
import { LogoMark } from './Logo';

export default function Receipt({ sale, onClose }) {
  return (
    <Modal
      title={`Reçu ${sale.number}`}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Fermer
          </button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Imprimer
          </button>
        </>
      }
    >
      <div className="receipt receipt-print">
        <div className="receipt-head">
          <LogoMark size={44} />
          <strong>{SHOP.name}</strong>
          {SHOP.address && <small>{SHOP.address}</small>}
          {SHOP.phone && <small>{SHOP.phone}</small>}
        </div>
        <div className="receipt-meta">
          <span>N° {sale.number}</span>
          <span>{dateTime(sale.created_at)}</span>
          <span>Client : {sale.customer_name || 'Client comptoir'}</span>
          {sale.status === 'cancelled' && <b className="receipt-cancelled">VENTE ANNULÉE</b>}
        </div>
        <table className="receipt-table">
          <tbody>
            {sale.items.map((l, i) => (
              <tr key={i}>
                <td>
                  <strong>{l.name}</strong>
                  <small>
                    {l.color} · {l.storage}
                  </small>
                </td>
                <td className="r">
                  {l.quantity} × {money(l.unit_price)}
                </td>
                <td className="r">{money(l.quantity * l.unit_price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="receipt-total">
          <span>Total</span>
          <strong>{money(sale.total, true)}</strong>
        </div>
        <div className="receipt-foot">
          <span>Paiement : {PAYMENTS[sale.payment_method] || sale.payment_method}</span>
          {sale.note && <span>Note : {sale.note}</span>}
          <em>Merci de votre confiance !</em>
        </div>
      </div>
    </Modal>
  );
}
