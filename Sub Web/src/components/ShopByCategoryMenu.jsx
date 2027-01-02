import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, ChevronDown, LayoutGrid } from 'lucide-react';
import { getImageUrl } from '@/lib/utils';
import { useCategories } from '@/contexts/CategoryContext';
import { useLanguage } from '@/contexts/LanguageContext';
import CategoryIcon from '@/components/CategoryIcon';

const ShopByCategoryMenu = () => {
  const { categories, loading } = useCategories();
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const isHomePage = pathname === '/';
  const getCatName = (cat) => language === 'bn' && cat.nameBn ? cat.nameBn : cat.name;

  const [isOpen, setIsOpen] = useState(false);
  const [hoveredL1, setHoveredL1] = useState(null);
  const [hoveredL2, setHoveredL2] = useState(null);
  const menuRef = useRef(null);
  // Track when mouse is inside the dropdown panel
  const closeTimer = useRef(null);
  // 'mouse' | 'touch' | 'pen' | '' (keyboard): decides whether a click toggles, opens or navigates
  const pointer = useRef('');
  const buttonRef = useRef(null);

  const openMenu = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setIsOpen(true);
  };

  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => {
      setIsOpen(false);
      setHoveredL1(null);
      setHoveredL2(null);
    }, 120);
  };

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };

  const closeMenu = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setIsOpen(false);
    setHoveredL1(null);
    setHoveredL2(null);
  };

  useEffect(() => { closeMenu(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      closeMenu();
      buttonRef.current?.focus();
    };
    const onOutside = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) closeMenu(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
    };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Touch has no hover: the first tap shows the subcategories, the second tap opens the category.
  const tapToExpand = (e, isExpanded, hasKids, expand) => {
    if (pointer.current === 'touch' && hasKids && !isExpanded) { e.preventDefault(); expand(); return; }
    closeMenu();
  };

  if (loading) {
    return (
      <div className="relative">
        <button className="flex h-12 min-w-[240px] items-center gap-2 bg-primary-deep px-4 text-white animate-pulse">
          <LayoutGrid className="w-4 h-4" />
          <span className="font-bold text-sm uppercase tracking-wide">Shop by Category</span>
        </button>
      </div>
    );
  }

  const visibleL1 = categories.filter(c => !isHomePage || c.slug !== 'grocery');
  const activeL1 = hoveredL1 ? categories.find(c => (c._id || c.id) === hoveredL1) : null;
  const activeL2 = hoveredL2 && activeL1 ? (activeL1.subcategories || []).find(s => (s._id || s.id) === hoveredL2) : null;

  const hasL2 = activeL1 && activeL1.subcategories && activeL1.subcategories.length > 0;
  const hasL3 = activeL2 && activeL2.subcategories && activeL2.subcategories.length > 0;

  return (
    <div
      className="relative"
      ref={menuRef}
      onPointerDownCapture={(e) => { pointer.current = e.pointerType; }}
      onKeyDownCapture={() => { pointer.current = ''; }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') scheduleClose(); }}
      onPointerEnter={cancelClose}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeMenu(); }}
    >
      {/* Toggle Button */}
      <button
        ref={buttonRef}
        type="button"
        // a mouse has already opened it by hovering, so its click must not close it again
        onClick={() => (pointer.current === 'mouse' ? openMenu() : isOpen ? closeMenu() : openMenu())}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') openMenu(); }}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className={`flex h-12 min-w-[240px] items-center gap-2 px-4 text-sm font-bold uppercase tracking-wide text-white transition-colors duration-200 hover:bg-sale focus-visible:bg-sale focus-visible:outline-none ${isOpen ? 'bg-sale' : 'bg-primary-deep'}`}
      >
        <LayoutGrid className="w-4 h-4" aria-hidden="true" />
        <span>Shop by Category</span>
        <ChevronDown className={`ml-auto w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {/* 3-Column Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 bg-white rounded-b-xl shadow-2xl border border-gray-200 z-50 flex overflow-hidden"
          style={{ minWidth: 224, maxHeight: 'min(520px, calc(100vh - 12rem))' }}
        >
          {/* Column 1: L1 Main Categories */}
          <div className="w-56 bg-white border-r border-gray-100 overflow-y-auto overscroll-contain flex-shrink-0">
            {visibleL1.map((cat) => {
              const catId = cat._id || cat.id;
              const isActive = hoveredL1 === catId;
              return (
                <Link
                  key={catId}
                  to={`/category/${cat.slug}`}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setHoveredL1(catId); setHoveredL2(null); } }}
                  onFocus={() => { if (pointer.current !== 'touch') { setHoveredL1(catId); setHoveredL2(null); } }}
                  onClick={(e) => tapToExpand(e, hoveredL1 === catId, cat.subcategories?.length > 0, () => { setHoveredL1(catId); setHoveredL2(null); })}
                  className={`group flex items-center gap-2.5 px-3 py-2.5 cursor-pointer border-b border-gray-50 transition-colors duration-200 ${
                    isActive ? 'bg-sale text-white' : 'text-gray-800 hover:bg-sale hover:text-white'
                  }`}
                >
                  <span className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    {cat.image ? (
                      <img src={getImageUrl(cat.image)} alt={cat.name} className="w-5 h-5 object-contain" />
                    ) : (
                      <CategoryIcon icon={cat.icon} image={cat.image} name={cat.name} className={`w-5 h-5 transition-colors ${isActive ? 'text-white' : 'text-primary group-hover:text-white'}`} />
                    )}
                  </span>
                  <span className="flex-1 text-sm font-semibold truncate">{getCatName(cat)}</span>
                  {cat.subcategories && cat.subcategories.length > 0 && (
                    <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 transition-colors ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'}`} />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Column 2: L2 Subcategories (shown when L1 is hovered) */}
          {hasL2 && (
            <div className="w-56 bg-gray-50 border-r border-gray-100 overflow-y-auto overscroll-contain flex-shrink-0">
              {/* L1 header link */}
              <Link
                to={`/category/${activeL1.slug}`}
                onClick={closeMenu}
                className="block px-3 py-2 text-xs font-bold text-primary uppercase tracking-wide border-b border-gray-200 hover:bg-sale hover:text-white transition-colors duration-200"
              >
                All {getCatName(activeL1)}
              </Link>
              {activeL1.subcategories.map((sub) => {
                const subId = sub._id || sub.id;
                const isActive = hoveredL2 === subId;
                return (
                  <Link
                    key={subId}
                    to={`/category/${sub.slug}`}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHoveredL2(subId); }}
                    onFocus={() => { if (pointer.current !== 'touch') setHoveredL2(subId); }}
                    onClick={(e) => tapToExpand(e, hoveredL2 === subId, sub.subcategories?.length > 0, () => setHoveredL2(subId))}
                    className={`group flex items-center justify-between px-3 py-2.5 cursor-pointer border-b border-gray-100 transition-colors duration-200 ${
                      isActive ? 'bg-sale text-white' : 'text-gray-800 hover:bg-sale hover:text-white'
                    }`}
                  >
                    <span className="flex-1 text-sm font-medium truncate">{getCatName(sub)}</span>
                    {sub.subcategories && sub.subcategories.length > 0 && (
                      <ChevronRight className={`w-3.5 h-3.5 flex-shrink-0 ml-1 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'}`} />
                    )}
                  </Link>
                );
              })}
            </div>
          )}

          {/* Column 3: L3 Sub-subcategories (shown when L2 is hovered) */}
          {hasL3 && (
            <div className="w-56 bg-white overflow-y-auto overscroll-contain flex-shrink-0">
              {/* L2 header link */}
              <Link
                to={`/category/${activeL2.slug}`}
                onClick={closeMenu}
                className="block px-3 py-2 text-xs font-bold text-primary uppercase tracking-wide border-b border-gray-200 hover:bg-sale hover:text-white transition-colors duration-200"
              >
                All {getCatName(activeL2)}
              </Link>
              {activeL2.subcategories.map((third) => {
                const thirdId = third._id || third.id;
                return (
                  <Link
                    key={thirdId}
                    to={`/category/${third.slug}`}
                    onClick={closeMenu}
                    className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-gray-800 border-b border-gray-50 hover:bg-sale hover:text-white transition-colors duration-200"
                  >
                    <span className="truncate">{getCatName(third)}</span>
                    {third.subcategories && third.subcategories.length > 0 && (
                      <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 ml-1 text-gray-400" />
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ShopByCategoryMenu;
