import { Link } from 'react-router-dom';
import { LogoMark } from '../components/Logo';

export default function NotFound() {
  return (
    <div className="notfound">
      <LogoMark size={72} />
      <h1>404</h1>
      <p>Cette page n'existe pas ou a été déplacée.</p>
      <Link to="/" className="btn btn-primary">
        Retour à l'accueil
      </Link>
    </div>
  );
}
