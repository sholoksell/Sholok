export default function Logo({ collapsed = false, size = "md", dark = false }) {
  const sizes = { sm: 'text-sm', md: 'text-base', lg: 'text-xl' };
  return (
    <div className="flex items-center gap-2 select-none">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-600 to-purple-700 flex items-center justify-center shadow-md flex-shrink-0">
        <span className="text-white font-black text-xs tracking-tight">SN</span>
      </div>
      {!collapsed && (
        <div>
          <div className={`font-black ${sizes[size]} leading-none tracking-tight`}>
            <span className="text-brand-600">SHOLOK</span>
            <span className={dark ? "text-white" : "text-gray-900 dark:text-white"}> NEWS</span>
          </div>
          <div className="text-[9px] text-gray-400 dark:text-gray-500 uppercase tracking-widest font-medium leading-none mt-0.5">Vendor Portal</div>
        </div>
      )}
    </div>
  );
}
