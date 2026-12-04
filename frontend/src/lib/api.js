import axios from 'axios';

export const API_ORIGIN = (process.env.REACT_APP_API_URL || 'http://localhost:8000').replace(/\/$/, '');
export const TOKEN_KEY = 'mobyra_token';
export const USER_KEY = 'mobyra_user';

const api = axios.create({ baseURL: `${API_ORIGIN}/api`, timeout: 15000 });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new Event('mobyra:logout'));
    }
    const detail = err.response?.data?.detail;
    let message;
    if (Array.isArray(detail)) {
      message = detail.map((d) => `${d.loc?.[d.loc.length - 1] ?? ''} : ${d.msg}`).join(' · ');
    } else {
      message = detail || (err.request ? 'Impossible de joindre le serveur.' : err.message);
    }
    return Promise.reject(new Error(message));
  }
);

export default api;
