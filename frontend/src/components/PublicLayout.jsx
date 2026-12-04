import { Link, NavLink, Outlet } from 'react-router-dom';
import { Store, MapPin, Phone } from 'lucide-react';
import Logo from './Logo';
import { SHOP } from '../lib/format';
import { useAuth } from '../context/AuthContext';

export default function PublicLayout() {
  const { isAuth } = useAuth();
  return (
    <div className="public">
      <header className="pub-header">
        <div className="container pub-header-in">
          <Logo size={38} />
          <nav className="pub-nav">
            <NavLink to="/" end>
              Boutique
            </NavLink>
          </nav>
          <Link to={isAuth ? '/admin' : '/admin/login'} className="btn btn-dark btn-sm">
            <Store size={16} /> Espace pro
          </Link>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="pub-footer">
        <div className="container pub-footer-in">
          <div>
            <Logo size={34} light tagline />
          </div>
          <div className="pub-footer-info">
            <strong>{SHOP.name}</strong>
            {SHOP.address && (
              <span>
                <MapPin size={14} /> {SHOP.address}
              </span>
            )}
            {SHOP.phone && (
              <span>
                <Phone size={14} /> {SHOP.phone}
              </span>
            )}
          </div>
          <small>© {new Date().getFullYear()} Mobyra. Tous droits réservés.</small>
        </div>
      </footer>
    </div>
  );
}
