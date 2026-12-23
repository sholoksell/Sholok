import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, clearToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  const [expired, setExpired] = useState(null);

  const refresh = useCallback(async () => {
    if (!getToken()) { setVendor(null); setLoading(false); return null; }
    try { const v = await api.get('/vendor/me'); setVendor(v); return v; }
    catch { setVendor(null); return null; }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const onExpired = (e) => { setVendor(null); setExpired(e.detail || {}); };
    window.addEventListener('vendor-auth-expired', onExpired);
    return () => window.removeEventListener('vendor-auth-expired', onExpired);
  }, []);

  // throws ApiError (with .code VENDOR_PENDING / VENDOR_REJECTED / VENDOR_SUSPENDED and .data.reason) when login is refused
  const login = async (email, password) => {
    const r = await api.public.post('/vendor/auth/login', { email, password });
    setToken(r.token); setVendor(r.vendor); setExpired(null);
    return r.vendor;
  };
  const logout = () => { clearToken(); setVendor(null); setExpired(null); };
  const adoptToken = (t) => { setToken(t); };

  return <AuthContext.Provider value={{ vendor, user: vendor, loading, expired, login, logout, refresh, adoptToken, setVendor }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
