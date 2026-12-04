import { useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, Loader2 } from 'lucide-react';
import api from '../lib/api';
import { imgUrl } from '../lib/format';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

const EMPTY = {
  name: '',
  brand: '',
  description: '',
  price: '',
  cost: '',
  rating: 4.5,
  image_url: '',
  variants: [{ color: '', colorHex: '#2d2d2d', storage: '128GB', stock: 0 }],
};

export default function ProductForm({ product, brands = [], onClose, onSaved }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState(() =>
    product
      ? { ...product, cost: product.cost ?? '', variants: product.variants.map((v) => ({ ...v })) }
      : EMPTY
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setVariant = (i, k, v) =>
    setForm((f) => ({ ...f, variants: f.variants.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)) }));
  const addVariant = () =>
    setForm((f) => ({ ...f, variants: [...f.variants, { color: '', colorHex: '#cccccc', storage: '128GB', stock: 0 }] }));
  const removeVariant = (i) => setForm((f) => ({ ...f, variants: f.variants.filter((_, idx) => idx !== i) }));

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/upload', fd);
      set('image_url', res.url);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (Number(form.cost) > Number(form.price)) {
      setError("Le prix d'achat dépasse le prix de vente : vérifiez les montants.");
      return;
    }
    const payload = {
      name: form.name,
      brand: form.brand,
      description: form.description,
      price: Number(form.price),
      cost: Number(form.cost) || 0,
      rating: Number(form.rating) || 0,
      image_url: form.image_url || '',
      variants: form.variants.map((v) => ({ ...v, stock: Number(v.stock) || 0 })),
    };
    setSaving(true);
    try {
      const saved = product ? await api.put(`/products/${product.id}`, payload) : await api.post('/products', payload);
      toast.success(product ? 'Téléphone mis à jour' : 'Téléphone ajouté au catalogue');
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={product ? `Modifier ${product.name}` : 'Ajouter un téléphone'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" form="product-form" disabled={saving || uploading}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="form-grid">
        <div className="upload-box" onClick={() => fileRef.current?.click()}>
          {form.image_url ? (
            <img src={imgUrl(form.image_url)} alt="Aperçu" />
          ) : (
            <div className="upload-ph">
              {uploading ? <Loader2 className="spin" size={26} /> : <ImagePlus size={26} />}
              <span>Ajouter une photo</span>
              <small>JPG, PNG ou WEBP · 5 Mo max</small>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files[0])} />
        </div>

        <div className="form-fields">
          <label className="field">
            <span className="label">Nom du modèle</span>
            <input className="input" required minLength={2} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="ex. Galaxy S24" />
          </label>
          <label className="field">
            <span className="label">Marque</span>
            <input className="input" required list="brand-list" value={form.brand} onChange={(e) => set('brand', e.target.value)} placeholder="ex. Samsung" />
            <datalist id="brand-list">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </label>
          <div className="row-3">
            <label className="field">
              <span className="label">Prix de vente</span>
              <input className="input" type="number" min="1" step="any" required value={form.price} onChange={(e) => set('price', e.target.value)} />
            </label>
            <label className="field">
              <span className="label">Prix d'achat</span>
              <input className="input" type="number" min="0" step="any" value={form.cost} onChange={(e) => set('cost', e.target.value)} />
            </label>
            <label className="field">
              <span className="label">Note (0-5)</span>
              <input className="input" type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(e) => set('rating', e.target.value)} />
            </label>
          </div>
        </div>

        <label className="field span-2">
          <span className="label">Description</span>
          <textarea className="input" rows={3} required minLength={10} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Écran, puce, appareil photo, points forts…" />
        </label>

        <div className="span-2">
          <div className="label-row">
            <span className="label">Variantes (couleur · capacité · stock)</span>
            <button type="button" className="btn btn-soft btn-sm" onClick={addVariant}>
              <Plus size={15} /> Variante
            </button>
          </div>
          <div className="variant-rows">
            {form.variants.map((v, i) => (
              <div className="variant-row" key={i}>
                <input type="color" className="color-input" value={v.colorHex} onChange={(e) => setVariant(i, 'colorHex', e.target.value)} aria-label="Couleur" />
                <input className="input" required placeholder="Nom de la couleur" value={v.color} onChange={(e) => setVariant(i, 'color', e.target.value)} />
                <input className="input" required placeholder="128GB" value={v.storage} onChange={(e) => setVariant(i, 'storage', e.target.value)} />
                <input className="input" type="number" min="0" required value={v.stock} onChange={(e) => setVariant(i, 'stock', e.target.value)} aria-label="Stock" />
                <button type="button" className="btn btn-ghost btn-icon" disabled={form.variants.length === 1} onClick={() => removeVariant(i)} aria-label="Retirer">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
        {error && <p className="form-error span-2">{error}</p>}
      </form>
    </Modal>
  );
}
