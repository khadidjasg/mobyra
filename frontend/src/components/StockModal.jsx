import { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

export default function StockModal({ product, onClose, onChanged }) {
  const toast = useToast();
  const [current, setCurrent] = useState(product);
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState(false);

  const key = (v) => `${v.color}|${v.storage}`;

  const adjust = async (v, operation) => {
    const quantity = Number(qty[key(v)] || 1);
    if (!(quantity > 0)) return;
    setBusy(true);
    try {
      const updated = await api.patch(`/products/${current.id}/stock`, {
        color: v.color,
        storage: v.storage,
        quantity,
        operation,
      });
      setCurrent((c) => ({ ...updated, cost: updated.cost ?? c.cost }));
      onChanged?.(updated);
      toast.success(operation === 'restock' ? `+${quantity} ajouté au stock` : `−${quantity} retiré du stock`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Stock — ${current.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Terminé</button>}>
      <div className="stock-list">
        {current.variants.map((v) => (
          <div className="stock-row" key={key(v)}>
            <span className="swatch" style={{ background: v.colorHex }} />
            <div className="stock-name">
              <strong>{v.color}</strong>
              <small>{v.storage}</small>
            </div>
            <span className={`stock-count ${v.stock <= 0 ? 'bad' : v.stock <= 3 ? 'warn' : ''}`}>{v.stock}</span>
            <input
              className="input qty"
              type="number"
              min="1"
              value={qty[key(v)] ?? 1}
              onChange={(e) => setQty({ ...qty, [key(v)]: e.target.value })}
              aria-label="Quantité"
            />
            <button className="btn btn-soft btn-icon" disabled={busy} onClick={() => adjust(v, 'restock')} title="Ajouter au stock" aria-label="Ajouter">
              <Plus size={16} />
            </button>
            <button className="btn btn-ghost btn-icon" disabled={busy} onClick={() => adjust(v, 'remove')} title="Retirer du stock" aria-label="Retirer">
              <Minus size={16} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
