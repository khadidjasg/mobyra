import { useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { LayoutDashboard, Package, Receipt, BarChart3, LogOut, Menu, ExternalLink } from 'lucide-react';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  { to: '/admin', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/admin/inventory', label: 'Inventaire', icon: Package },
  { to: '/admin/sales', label: 'Ventes', icon: Receipt },
  { to: '/admin/reports', label: 'Rapports', icon: BarChart3 },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="admin">
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="side-top">
          <Logo size={38} to="/admin" light tagline />
        </div>
        <nav className="side-nav" onClick={() => setOpen(false)}>
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="side-link">
              <Icon size={19} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <Link to="/" className="side-link">
            <ExternalLink size={19} /> Voir la boutique
          </Link>
          <div className="side-user">
            <span className="avatar">{(user || 'A')[0].toUpperCase()}</span>
            <div>
              <strong>{user}</strong>
              <small>Administrateur</small>
            </div>
            <button className="btn btn-ghost btn-icon" onClick={logout} title="Se déconnecter" aria-label="Se déconnecter">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="side-backdrop" onClick={() => setOpen(false)} />}
      <div className="admin-main">
        <header className="admin-topbar">
          <button className="btn btn-ghost btn-icon" onClick={() => setOpen(true)} aria-label="Menu">
            <Menu size={22} />
          </button>
          <Logo size={30} to="/admin" />
        </header>
        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
