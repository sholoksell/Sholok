import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from './AuthContext.jsx';

const Ctx = createContext({ items: [], unread: 0, reload: () => {}, markAll: () => {}, markOne: () => {} });

export function NotifProvider({ children }) {
  const { vendor } = useAuth();
  const [state, setState] = useState({ items: [], unread: 0 });

  const reload = useCallback(async () => {
    try { const r = await api.get('/vendor/notifications?limit=8'); setState({ items: r.items, unread: r.unread }); } catch { /* keep last */ }
  }, []);
  useEffect(() => {
    if (!vendor) return undefined;
    reload();
    const t = setInterval(reload, 60000);
    return () => clearInterval(t);
  }, [vendor, reload]);

  const markAll = async () => { await api.post('/vendor/notifications/read-all'); reload(); };
  const markOne = async (id) => { await api.post(`/vendor/notifications/${id}/read`); reload(); };
  return <Ctx.Provider value={{ ...state, reload, markAll, markOne }}>{children}</Ctx.Provider>;
}
export const useNotifs = () => useContext(Ctx);
