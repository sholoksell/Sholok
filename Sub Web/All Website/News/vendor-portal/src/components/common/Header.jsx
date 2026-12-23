import { useState } from 'react';
import { Search, Bell, Moon, Sun, ChevronDown, Settings, LogOut, User, Menu, Shield } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifs } from '../../context/NotifContext.jsx';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '../../utils.js';

export default function Header({ onMenuToggle }) {
  const { dark, toggle } = useTheme();
  const { vendor, logout } = useAuth();
  const { items, unread, markAll, markOne } = useNotifs();
  const navigate = useNavigate();
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [q, setQ] = useState('');

  const handleLogout = () => { logout(); navigate('/login'); };
  const search = (e) => { e.preventDefault(); navigate(`/my-news?search=${encodeURIComponent(q.trim())}`); };

  return (
    <header className="h-16 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 flex items-center px-4 gap-3 sticky top-0 z-30">
      <button onClick={onMenuToggle} aria-label="Open menu" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors lg:hidden"><Menu size={18} className="text-gray-600 dark:text-gray-400" /></button>

      <form onSubmit={search} className="flex-1 max-w-md">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search my news…" className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all placeholder-gray-400" />
        </div>
      </form>

      <div className="flex items-center gap-1 ml-auto">
        <button onClick={toggle} aria-label="Toggle theme" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors">{dark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-gray-600" />}</button>

        <div className="relative">
          <button onClick={() => { setShowNotifs((v) => !v); setShowProfile(false); }} aria-label="Notifications" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors relative">
            <Bell size={18} className="text-gray-600 dark:text-gray-400" />
            {unread > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">{unread}</span>}
          </button>
          {showNotifs && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-fade-in">
              <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <span className="font-semibold text-sm">Notifications</span>
                {unread > 0 && <button onClick={markAll} className="text-xs text-brand-600 hover:underline">Mark all read</button>}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-gray-50 dark:divide-gray-800">
                {items.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-400">No notifications yet</p>}
                {items.slice(0, 6).map((n) => (
                  <div key={n.id} onClick={() => { markOne(n.id); setShowNotifs(false); if (n.link) navigate(n.link); }} className={`px-4 py-3 flex gap-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer ${!n.is_read ? 'bg-brand-50/50 dark:bg-brand-900/10' : ''}`}>
                    <div className={`w-2 h-2 mt-1.5 rounded-full flex-shrink-0 ${!n.is_read ? 'bg-brand-500' : 'bg-transparent'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-gray-900 dark:text-white">{n.title}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{n.message}</p>
                      <p className="text-[10px] text-gray-400 mt-1">{timeAgo(n.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
                <button onClick={() => { navigate('/notifications'); setShowNotifs(false); }} className="text-xs text-brand-600 font-semibold hover:underline w-full text-center">View all notifications</button>
              </div>
            </div>
          )}
        </div>

        <div className="relative ml-1">
          <button onClick={() => { setShowProfile((v) => !v); setShowNotifs(false); }} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors">
            {vendor?.logo ? <img src={vendor.logo} alt="" className="w-8 h-8 rounded-full object-cover" /> : <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs">{vendor?.name?.charAt(0) || 'V'}</div>}
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-gray-900 dark:text-white leading-tight">{vendor?.name}</p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">{vendor?.vendor_type_label}</p>
            </div>
            <ChevronDown size={14} className="text-gray-400 hidden md:block" />
          </button>
          {showProfile && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-xl z-50 overflow-hidden animate-fade-in">
              <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{vendor?.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{vendor?.email}</p>
                <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-400"><Shield size={9} />Vendor · {vendor?.vendor_code}</span>
              </div>
              <div className="p-1.5">
                <button onClick={() => { navigate('/profile'); setShowProfile(false); }} className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"><User size={14} />My Profile</button>
                <button onClick={() => { navigate('/settings'); setShowProfile(false); }} className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"><Settings size={14} />Settings</button>
                <div className="border-t border-gray-100 dark:border-gray-800 mt-1 pt-1">
                  <button onClick={handleLogout} className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"><LogOut size={14} />Sign Out</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
