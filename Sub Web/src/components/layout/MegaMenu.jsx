import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ChevronDown, Store } from 'lucide-react';
import { categoryService } from '@/services/categoryService';
import CategoryIcon from '@/components/CategoryIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import api from '@/lib/axios';
import ShopByCategoryMenu from '@/components/ShopByCategoryMenu';

// Recursive renderer for depth 3+ (L4, L5, ...)
const RecursiveSubItems = ({ items, depth, getCatName }) => (
  <ul className={depth === 0 ? 'space-y-2 mt-2' : 'ml-3 mt-1 space-y-1 border-l border-border pl-2'}>
    {items.map((item) => (
      <li key={item._id}>
        <Link
          to={`/category/${item.slug}`}
          className={`block transition-colors hover:text-primary ${
            depth === 0
              ? 'text-sm text-muted-foreground'
              : 'text-xs text-muted-foreground/80'
          }`}
        >
          {getCatName(item)}
        </Link>
        {item.subcategories?.length > 0 && (
          <RecursiveSubItems
            items={item.subcategories}
            depth={depth + 1}
            getCatName={getCatName}
          />
        )}
      </li>
    ))}
  </ul>
);

// feature_key → route (fallback if DB has no link)
const FEATURE_ROUTES = {
  flash_sales: '/flash-sales', discover: '/discover', offers: '/offers',
  bundles: '/bundles', summer_fest: '/summer-fest', great_deals: '/deals',
  buy_save: '/buy-save', our_brands: '/brands',
};

const MegaMenu = () => {
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [showMegaMenu, setShowMegaMenu] = useState(false);
  const [features, setFeatures] = useState([]);
  const { language } = useLanguage();

  useEffect(() => {
    api.get('/megamenu-features/public')
      .then(r => setFeatures(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});
  }, []);

  const getCatName = (cat) => language === 'bn' && cat.nameBn ? cat.nameBn : cat.name;

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const data = await categoryService.getPublicAll();
      const normalize = (nodes) => (nodes || []).map((n) => ({
        ...n, subcategories: normalize(n.children || n.subcategories || []),
      }));
      setCategories(normalize(data) || []);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const handleMouseEnter = (category) => {
    setActiveCategory(category);
    setShowMegaMenu(true);
  };

  const handleMouseLeave = () => {
    setShowMegaMenu(false);
    setActiveCategory(null);
  };

  const getCategoryIcon = (category) => {
    const iconMap = {
      'food': '🍽️', 'fruits': '🍎', 'vegetables': '🥬', 'meat': '🥩',
      'fish': '🐟', 'dairy': '🥛', 'beverages': '☕', 'drinks': '🥤',
      'snacks': '🍪', 'frozen': '🧊', 'baby': '👶', 'cleaning': '🧹',
      'pet': '🐾', 'beauty': '💄', 'health': '💊', 'fashion': '👗',
      'home': '🏠', 'kitchen': '🍳', 'stationery': '📝', 'toys': '🎮',
      'sports': '⚽', 'gadget': '📱',
    };
    const key = Object.keys(iconMap).find(
      (k) => category.name.toLowerCase().includes(k) || category.slug.toLowerCase().includes(k)
    );
    return category.icon || iconMap[key] || '📦';
  };

  const mainCategories = categories.filter((c) => !c.parentId && c.slug !== 'grocery').slice(0, 10);

  // Build a map of feature_key → feature for quick lookup
  const featureMap = Object.fromEntries(features.map(f => [f.feature_key, f]));

  // Render a feature link with optional icon_image (Place 1)
  const FeatureLink = ({ featureKey, defaultEmoji, defaultLabel, defaultTo, className }) => {
    const f = featureMap[featureKey];
    const to = f?.link || defaultTo;
    const label = f?.name || defaultLabel;
    const emoji = f?.emoji || defaultEmoji;
    return (
      <Link to={to} className={`flex items-center gap-1.5 px-3 py-3 text-sm font-medium hover:bg-muted/50 transition-colors whitespace-nowrap ${className}`}>
        {f?.icon_image ? (
          <img src={f.icon_image} alt="" className="w-5 h-5 rounded object-cover flex-shrink-0" onError={e => { e.target.style.display='none'; }} />
        ) : (
          <span>{emoji}</span>
        )}
        {label}
      </Link>
    );
  };

  const navLink = "rounded-full px-3.5 py-2 text-sm font-semibold tracking-normal text-white/95 whitespace-nowrap transition-colors duration-200 hover:bg-sale hover:text-white focus-visible:bg-sale focus-visible:text-white focus-visible:outline-none";
  return (
    <nav aria-label="Main" className="bg-primary text-white shadow-card">
      <div className="container mx-auto">
        <div className="flex h-12 items-center gap-1">
          {/* Shop by Category — outside overflow container so the dropdown is not clipped */}
          <div className="relative z-50 mr-3 flex-shrink-0 self-stretch">
            <ShopByCategoryMenu />
          </div>
          {/* Scrollable nav links */}
          <div className="scrollbar-hide flex flex-1 items-center gap-1 overflow-x-auto">
            <Link to="/flash-sales" className={navLink + " flex items-center gap-1"}>⚡ Flash Sale</Link>
            <Link to="/discover" className={navLink}>Discover</Link>
            <Link to="/offers" className={navLink}>Offers &amp; Deals</Link>
            <Link to="/bundles" className={navLink}>Bundle Deals</Link>
            <Link to="/summer-fest" className={navLink}>Festivals &amp; Celebrations</Link>
            <Link to="/brands" className={navLink}>Shop by Brand</Link>
          </div>
          <Link
            to="/vendor/apply"
            className="ml-2 flex h-9 flex-shrink-0 items-center gap-2 rounded-full border border-white/40 bg-white/10 px-3 lg:px-5 text-sm font-bold tracking-normal text-white whitespace-nowrap transition-all duration-200 hover:border-sale hover:bg-sale hover:text-white focus-visible:border-sale focus-visible:bg-sale focus-visible:outline-none"
          >
            <Store className="h-4 w-4" aria-hidden="true" /> Become a Seller
          </Link>
        </div>
      </div>
    </nav>
  );
};

export default MegaMenu;
