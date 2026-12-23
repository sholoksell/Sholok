import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, User, Newspaper, PenSquare, Clock, Image, BarChart2, MessageSquare, Bell, Settings, ChevronLeft, LogOut, PlusCircle, FileEdit, CheckCircle, XCircle } from 'lucide-react';
import Logo from './Logo.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifs } from '../../context/NotifContext.jsx';

const NAV = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
  { label: 'My Profile', icon: User, to: '/profile' },
  { label: 'My News', icon: Newspaper, to: '/my-news' },
  { label: 'Submit News', icon: PenSquare, to: '/submit-news' },
  { label: 'Draft News', icon: FileEdit, to: '/my-news?status=draft' },
  { label: 'Pending Approval', icon: Clock, to: '/pending' },
  { label: 'Published News', icon: CheckCircle, to: '/my-news?status=published' },
  { label: 'Rejected News', icon: XCircle, to: '/my-news?status=rejected' },
  { label: 'Media Library', icon: Image, to: '/media' },
  { label: 'Analytics', icon: BarChart2, to: '/analytics' },
  { label: 'Notifications', icon: Bell, to: '/notifications' },
  { label: 'Messages & Support', icon: MessageSquare, to: '/messages' },
  { label: 'Settings', icon: Settings, to: '/settings' },
];

export default function Sidebar({ collapsed, onCollapse, onNavigate }) {
  const { vendor, logout } = useAuth();
  const { unread } = useNotifs();
  const navigate = useNavigate();
  const loc = useLocation();

  const isActive = (to) => {
    const [path, q] = to.split('?');
    if (loc.pathname !== path && !(path !== '/dashboard' && path !== '/my-news' && loc.pathname.startsWith(path + '/'))) return false;
    const cur = new URLSearchParams(loc.search).get('status');
    if (q) return cur === new URLSearchParams(q).get('status');
    if (path === '/my-news') return !['draft', 'published', 'rejected'].includes(cur);
    return true;
  };

  return (
    <aside className={`flex flex-col bg-gray-950 text-white transition-all duration-300 ease-in-out flex-shrink-0 ${collapsed ? 'w-[72px]' : 'w-[260px]'}`} style={{ height: '100vh', position: 'sticky', top: 0 }}>
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-800">
        <Logo collapsed={collapsed} dark />
        <button onClick={onCollapse} aria-label="Collapse sidebar" className={`p-1.5 hover:bg-gray-800 rounded-lg transition-all hidden lg:block ${collapsed ? 'rotate-180' : ''}`}>
          <ChevronLeft size={16} className="text-gray-400" />
        </button>
      </div>

      <div className={collapsed ? 'px-2 pt-3 pb-1' : 'px-3 pt-3 pb-1'}>
        <button onClick={() => { navigate('/submit-news'); onNavigate?.(); }} className={`w-full flex items-center justify-center gap-2 ${collapsed ? 'p-2.5' : 'px-3 py-2.5'} bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl transition-all shadow-lg shadow-brand-600/20`}>
          <PlusCircle size={collapsed ? 16 : 15} />{!collapsed && 'Submit News'}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto scrollbar-hide px-2 py-2 space-y-0.5">
        {NAV.map(({ label, icon: Icon, to }) => {
          const active = isActive(to);
          return (
            <NavLink key={to} to={to} onClick={onNavigate}
              className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'} px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 relative group ${active ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/20' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-100'}`}>
              <Icon size={18} className="flex-shrink-0" />
              {!collapsed && <span className="flex-1">{label}</span>}
              {!collapsed && label === 'Notifications' && unread > 0 && <span className="bg-red-500 text-white text-[9px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">{unread}</span>}
              {collapsed && <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-xs rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-50 transition-opacity">{label}</div>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-gray-800 p-3">
        {!collapsed ? (
          <div className="flex items-center gap-2.5">
            {vendor?.logo ? <img src={vendor.logo} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" /> : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">{vendor?.name?.charAt(0) || 'V'}</div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white leading-tight truncate">{vendor?.name}</p>
              <p className="text-[10px] text-gray-500 truncate">{vendor?.vendor_code} · {vendor?.organization || vendor?.vendor_type_label}</p>
            </div>
            <button onClick={() => { logout(); navigate('/login'); }} className="p-1.5 hover:bg-gray-800 rounded-lg transition-colors" title="Sign out" aria-label="Sign out"><LogOut size={14} className="text-gray-500 hover:text-red-400" /></button>
          </div>
        ) : (
          <button onClick={() => { logout(); navigate('/login'); }} className="w-full flex items-center justify-center p-2 hover:bg-gray-800 rounded-lg transition-colors" title="Sign out"><LogOut size={16} className="text-gray-500" /></button>
        )}
      </div>
    </aside>
  );
}
