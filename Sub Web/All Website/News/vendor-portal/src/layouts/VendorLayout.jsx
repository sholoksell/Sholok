import { useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import Sidebar from '../components/common/Sidebar.jsx';
import Header from '../components/common/Header.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { NotifProvider } from '../context/NotifContext.jsx';

export default function VendorLayout() {
  const { vendor, loading, expired } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-gray-500"><span className="animate-spin w-5 h-5 border-2 border-brand-600 border-t-transparent rounded-full mr-3" />Loading…</div>;
  if (!vendor) return <Navigate to="/login" replace state={{ from: loc.pathname, expired }} />;

  return (
    <NotifProvider>
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-gray-950">
      {mobileOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <div className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 fixed lg:static inset-y-0 left-0 z-50 lg:z-auto transition-transform duration-300`}>
        <Sidebar collapsed={collapsed} onCollapse={() => setCollapsed((c) => !c)} onNavigate={() => setMobileOpen(false)} />
      </div>
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header onMenuToggle={() => setMobileOpen((v) => !v)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
    </NotifProvider>
  );
}
