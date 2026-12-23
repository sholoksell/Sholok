import { Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect, createContext, useContext, Component } from 'react';
import api from './api';
import Login from './pages/Login';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import NewsList from './pages/NewsList';
import NewsForm from './pages/NewsForm';
import Categories from './pages/Categories';
import Authors from './pages/Authors';
import Media from './pages/Media';
import { VendorOverview, VendorList, VendorDetail, VendorNews, VendorNewsReview, VendorMedia, VendorLogs, VendorReports, VendorMessages } from './pages/VendorAdmin';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error('Admin page error:', err); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#D31710' }}>
        <h3>Something went wrong on this page.</h3>
        <p style={{ color: '#555', fontSize: 14 }}>{String(this.state.err.message || this.state.err)}</p>
        <button onClick={() => window.location.reload()} style={{ padding: '8px 18px', border: 'none', borderRadius: 8, background: '#5D0096', color: '#fff', cursor: 'pointer' }}>Reload</button>
      </div>
    );
  }
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', color:'#5D0096', fontSize:14 }}>Loading…</div>;
  return user ? children : <Navigate to="/" replace />;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('news_admin_token');
    if (!token) { setLoading(false); return; }
    api.me().then(u => setUser(u)).catch(() => localStorage.removeItem('news_admin_token')).finally(() => setLoading(false));
  }, []);

  const login = (u, token) => { localStorage.setItem('news_admin_token', token); setUser(u); };
  const logout = () => { localStorage.removeItem('news_admin_token'); setUser(null); };

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout }}>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
        <Route path="/dashboard" element={<ProtectedRoute><Layout><ErrorBoundary><Dashboard /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/news" element={<ProtectedRoute><Layout><ErrorBoundary><NewsList /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/news/create" element={<ProtectedRoute><Layout><ErrorBoundary><NewsForm /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/news/:id/edit" element={<ProtectedRoute><Layout><ErrorBoundary><NewsForm /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/categories" element={<ProtectedRoute><Layout><ErrorBoundary><Categories /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/authors" element={<ProtectedRoute><Layout><ErrorBoundary><Authors /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/media" element={<ProtectedRoute><Layout><ErrorBoundary><Media /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-overview" element={<ProtectedRoute><Layout><ErrorBoundary><VendorOverview /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendors" element={<ProtectedRoute><Layout><ErrorBoundary><VendorList /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendors/:id" element={<ProtectedRoute><Layout><ErrorBoundary><VendorDetail /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-news" element={<ProtectedRoute><Layout><ErrorBoundary><VendorNews /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-news/:id" element={<ProtectedRoute><Layout><ErrorBoundary><VendorNewsReview /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-media" element={<ProtectedRoute><Layout><ErrorBoundary><VendorMedia /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-logs" element={<ProtectedRoute><Layout><ErrorBoundary><VendorLogs /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-reports" element={<ProtectedRoute><Layout><ErrorBoundary><VendorReports /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="/vendor-messages" element={<ProtectedRoute><Layout><ErrorBoundary><VendorMessages /></ErrorBoundary></Layout></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthCtx.Provider>
  );
}
