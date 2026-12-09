import { Link } from 'react-router-dom';

export function LogoMark({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" role="img" aria-label="Mobyra" className="logo-mark">
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFB199" />
          <stop offset="0.55" stopColor="#FF6B8A" />
          <stop offset="1" stopColor="#7C5CF6" />
        </linearGradient>
        <linearGradient id="lg-screen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B2A45" />
          <stop offset="1" stopColor="#1E1626" />
        </linearGradient>
        <linearGradient id="lg-bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFD9CE" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="32" fill="url(#lg-bg)" />
      <circle cx="104" cy="24" r="40" fill="#fff" opacity="0.13" />
      <rect x="40" y="16" width="48" height="96" rx="13" fill="#1B1320" />
      <rect x="45" y="22" width="38" height="84" rx="9" fill="url(#lg-screen)" />
      <rect x="57" y="26" width="14" height="4" rx="2" fill="#fff" opacity="0.35" />
      <rect x="51" y="82" width="7" height="16" rx="2.5" fill="url(#lg-bar)" />
      <rect x="61" y="70" width="7" height="28" rx="2.5" fill="url(#lg-bar)" />
      <rect x="71" y="55" width="7" height="43" rx="2.5" fill="url(#lg-bar)" />
      <circle cx="74.5" cy="46" r="4" fill="#FFB199" />
      <circle cx="74.5" cy="46" r="7.5" fill="#FFB199" opacity="0.25" />
      <path d="M101 19l3 8.4 8.4 3-8.4 3-3 8.4-3-8.4-8.4-3 8.4-3z" fill="#fff" />
    </svg>
  );
}

export default function Logo({ size = 36, to = '/', light = false, tagline = false }) {
  return (
    <Link to={to} className={`logo ${light ? 'logo-light' : ''}`}>
      <LogoMark size={size} />
      <span className="logo-text">
        <strong>Mobyra — CI/CD J4</strong>
        {tagline && <small>Votre boutique, sous contrôle</small>}
      </span>
    </Link>
  );
}
