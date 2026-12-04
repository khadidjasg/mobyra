import { Link } from 'react-router-dom';
import { money, imgUrl, totalStock } from '../lib/format';
import { ProductImage, Stars, StockBadge } from './ui';

export default function ProductCard({ product }) {
  const stock = totalStock(product);
  const colors = [...new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()];
  return (
    <Link to={`/phones/${product.id}`} className={`pcard ${stock <= 0 ? 'is-out' : ''}`}>
      <div className="pcard-media">
        <ProductImage src={imgUrl(product.image_url)} alt={product.name} />
        <StockBadge stock={stock} />
      </div>
      <div className="pcard-body">
        <span className="pcard-brand">{product.brand}</span>
        <h3>{product.name}</h3>
        <div className="pcard-meta">
          <Stars value={product.rating} />
          <span className="dots">
            {colors.slice(0, 5).map(([name, hex]) => (
              <i key={name} title={name} style={{ background: hex }} />
            ))}
          </span>
        </div>
        <div className="pcard-price">
          <strong>{money(product.price)}</strong>
          <span className="pcard-cta">Voir →</span>
        </div>
      </div>
    </Link>
  );
}
