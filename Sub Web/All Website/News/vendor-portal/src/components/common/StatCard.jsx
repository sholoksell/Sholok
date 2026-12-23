import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function StatCard({ title, value, sub, change, icon: Icon, iconBg = 'bg-brand-100 dark:bg-brand-900/30', iconColor = 'text-brand-600 dark:text-brand-400', loading = false }) {
  const isPositive = change > 0;
  const isNeutral = change === 0 || change === undefined;

  if (loading) {
    return (
      <div className="card p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-24" />
          <div className="h-7 bg-gray-200 dark:bg-gray-800 rounded w-32" />
          <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-20" />
        </div>
      </div>
    );
  }

  return (
    <div className="card p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{title}</p>
        {Icon && (
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconBg}`}>
            <Icon size={18} className={iconColor} />
          </div>
        )}
      </div>
      <p className="text-2xl font-black text-gray-900 dark:text-white mb-1">{value}</p>
      {(sub || change !== undefined) && (
        <div className="flex items-center gap-2">
          {sub && <span className="text-xs text-gray-500 dark:text-gray-400">{sub}</span>}
          {change !== undefined && (
            <span className={`flex items-center gap-0.5 text-xs font-semibold ${isNeutral ? 'text-gray-400' : isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
              {isNeutral ? <Minus size={11} /> : isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {Math.abs(change)}%
            </span>
          )}
        </div>
      )}
    </div>
  );
}
