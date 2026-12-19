import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { useCategories } from '@/contexts/CategoryContext';
import { useLanguage } from '@/contexts/LanguageContext';
import CategoryIcon from '@/components/CategoryIcon';

const idOf = (c) => c._id || c.id;
const kidsOf = (c) => (Array.isArray(c.subcategories) ? c.subcategories : []);

// Returns the ids of every category on the path to `slug` (so the open branch is expanded).
const findPath = (nodes, slug, trail = []) => {
  for (const n of nodes) {
    const next = [...trail, idOf(n)];
    if (n.slug === slug) return next;
    const hit = findPath(kidsOf(n), slug, next);
    if (hit) return hit;
  }
  return null;
};

const Node = ({ cat, depth, expanded, toggle, activeSlug, onNavigate, getName }) => {
  const kids = kidsOf(cat);
  const id = idOf(cat);
  const open = expanded.has(id);
  const isActive = activeSlug && cat.slug === activeSlug;
  const panelId = `mcat-${id}`;

  return (
    <li>
      <div
        className={`flex items-stretch rounded-xl transition-colors ${
          isActive ? 'bg-primary-soft text-primary' : 'text-gray-800 active:bg-sale active:text-white'
        }`}
      >
        <Link
          to={`/category/${cat.slug || id}`}
          onClick={onNavigate}
          aria-current={isActive ? 'page' : undefined}
          className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-3 py-2 pr-2 ${depth === 0 ? 'pl-3' : 'pl-2'} ${
            isActive ? 'font-bold' : depth === 0 ? 'font-semibold' : 'font-medium'
          } text-sm`}
        >
          {depth === 0 && (
            <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
              <CategoryIcon icon={cat.icon} image={cat.image} name={cat.name} className="h-4 w-4" />
            </span>
          )}
          <span className="min-w-0 flex-1 break-words leading-snug">{getName(cat)}</span>
        </Link>
        {kids.length > 0 && (
          <button
            type="button"
            onClick={() => toggle(id)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${getName(cat)}`}
            className="grid min-h-[44px] w-12 flex-shrink-0 place-items-center rounded-xl text-gray-500 hover:text-sale"
          >
            <ChevronDown
              className={`h-5 w-5 transition-transform duration-200 ${open ? 'rotate-180 text-sale' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
      {kids.length > 0 && open && (
        <ul id={panelId} className="ml-5 mt-1 space-y-0.5 border-l-2 border-primary-soft pl-2">
          <li>
            <Link
              to={`/category/${cat.slug || id}`}
              onClick={onNavigate}
              className="flex min-h-[40px] items-center rounded-xl px-2 text-xs font-bold uppercase tracking-wide text-primary active:bg-sale active:text-white"
            >
              All {getName(cat)}
            </Link>
          </li>
          {kids.map((k) => (
            <Node
              key={idOf(k)}
              cat={k}
              depth={depth + 1}
              expanded={expanded}
              toggle={toggle}
              activeSlug={activeSlug}
              onNavigate={onNavigate}
              getName={getName}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

/**
 * Touch-friendly category tree for the mobile / tablet menu.
 * Uses the live production category tree (any depth); arrows only appear where subcategories exist.
 */
const MobileCategoryMenu = ({ onNavigate }) => {
  const { categories, loading } = useCategories();
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const getName = (c) => (language === 'bn' && c.nameBn ? c.nameBn : c.name);

  const activeSlug = pathname.startsWith('/category/') ? decodeURIComponent(pathname.split('/')[2] || '') : '';
  const initial = useMemo(() => new Set(activeSlug ? findPath(categories || [], activeSlug) || [] : []), [activeSlug, categories]);
  const [expanded, setExpanded] = useState(null);
  const open = expanded || initial;

  const toggle = (id) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  };

  if (loading) {
    return (
      <div className="space-y-2 px-1 py-2" aria-busy="true">
        {[...Array(5)].map((_, i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-gray-100" />)}
      </div>
    );
  }

  const list = (categories || []).filter((c) => pathname !== '/' || c.slug !== 'grocery');
  return (
    <ul className="space-y-0.5" aria-label="Shop by category">
      {list.map((c) => (
        <Node
          key={idOf(c)}
          cat={c}
          depth={0}
          expanded={open}
          toggle={toggle}
          activeSlug={activeSlug}
          onNavigate={onNavigate}
          getName={getName}
        />
      ))}
    </ul>
  );
};

export default MobileCategoryMenu;
