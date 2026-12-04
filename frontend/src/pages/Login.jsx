import { useState } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';

export default function Login() {
  const { isAuth, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (isAuth) return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(username.trim(), password);
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <aside className="login-art">
        <Logo size={44} light tagline />
        <div>
          <h2>Pilotez votre boutique avec clarté.</h2>
          <p>Stock, ventes, bénéfices et alertes : tout ce qu'il faut pour décider vite, au même endroit.</p>
        </div>
        <small>© {new Date().getFullYear()} Mobyra</small>
      </aside>
      <main className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <Link to="/" className="back">
            <ArrowLeft size={16} /> Retour à la boutique
          </Link>
          <h1>Connexion</h1>
          <p className="muted">Accédez à votre espace de gestion.</p>

          <label className="field">
            <span className="label">Identifiant</span>
            <div className="input-icon">
              <User size={17} />
              <input className="input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
          </label>
          <label className="field">
            <span className="label">Mot de passe</span>
            <div className="input-icon">
              <Lock size={17} />
              <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" className="eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Masquer' : 'Afficher'}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
      </main>
    </div>
  );
}
