import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { categoryService } from '@/services/categoryService';
import { productService } from '@/services/productService';
import ProductCard from '@/components/ProductCard';
import { ChevronRight } from 'lucide-react';
import CategoryFilters from '@/components/CategoryFilters';
import { EMPTY_FILTERS, activeFilterCount, applyFilters, buildFacets, priceOf } from '@/lib/categoryFilters';
import { getImageUrl } from '@/lib/utils';
import CategoryIcon from '@/components/CategoryIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import { useCategories } from '@/contexts/CategoryContext';
import CategoryTree from '@/components/CategoryTree';
import api from '@/lib/axios';

// Traverse the nested category tree and return the path (array) from root to targetSlug
function findCategoryPath(nodes, targetSlug, path = []) {
  for (const node of nodes) {
    const current = [...path, node];
    if (node.slug === targetSlug) return current;
    const kids = node.subcategories || node.children || [];
    if (kids.length > 0) {
      const found = findCategoryPath(kids, targetSlug, current);
      if (found) return found;
    }
  }
  return null;
}

const CategoryPage = () => {
  const { slug } = useParams();
  // "trending" is not a catalogue category: it shows exactly what the admin published, in their order.
  const isTrending = slug === 'trending';
  const { language } = useLanguage();
  const { categories } = useCategories();
  const getCatName = (cat) => cat ? (language === 'bn' && cat.nameBn ? cat.nameBn : cat.name) : '';
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState(null);
  const [products, setProducts] = useState([]);
  const [sort, setSort] = useState('newest');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const request = useRef(0);

  useEffect(() => {
    setSort(isTrending ? 'featured' : 'newest');
    setFilters(EMPTY_FILTERS);
    setPage(1);
    loadCategoryData();
  }, [slug]);

  const loadCategoryData = async () => {
    const seq = ++request.current; // a slower answer for the previous category must not win
    try {
      setLoading(true);
      if (isTrending) {
        setCategory({ name: 'Trending Now', nameBn: 'ট্রেন্ডিং' });
        const { data } = await api.get('/trending-now/published');
        if (seq === request.current) setProducts(data.items || []);
        return;
      }
      const categoryData = await categoryService.getBySlug(slug);
      const category = categoryData.category || categoryData;
      if (seq !== request.current) return;

      if (!category || !category.name) {
        setCategory(null);
        setLoading(false);
        return;
      }

      setCategory(category);

      // every page is read, so the count and the filters describe the whole category
      const all = [];
      for (let n = 1; n <= 20; n++) {
        const data = await productService.getAll({ category: slug, limit: 100, page: n });
        all.push(...(data.products || []));
        if ((data.products || []).length < 100) break;
      }
      if (seq === request.current) setProducts(all);
    } catch (error) {
      console.error('Error loading category:', error);
      if (seq === request.current) setCategory(null);
    } finally {
      if (seq === request.current) setLoading(false);
    }
  };

  // Full ancestor path from root → current category (for breadcrumb)
  const categoryPath = useMemo(() => {
    if (!slug || !categories?.length) return [];
    return findCategoryPath(categories, slug) || [];
  }, [categories, slug]);

  const facets = useMemo(() => buildFacets(products), [products]);

  const displayedProducts = useMemo(() => {
    const list = applyFilters(products, filters);
    switch (sort) {
      case 'featured':
        break;
      case 'price-low':
        list.sort((a, b) => priceOf(a) - priceOf(b));
        break;
      case 'price-high':
        list.sort((a, b) => priceOf(b) - priceOf(a));
        break;
      case 'name':
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        break;
      case 'newest':
      default:
        list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        break;
    }
    return list;
  }, [products, filters, sort]);

  const PAGE_SIZE = 24;
  const pages = Math.max(1, Math.ceil(displayedProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const pageProducts = displayedProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const goToPage = (n) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const found = displayedProducts.length;

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!category) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Category Not Found</h1>
        <Link to="/" className="text-primary hover:underline">Return to Home</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Breadcrumb */}
      <div className="bg-muted/50 py-3">
        <div className="container mx-auto px-4">
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <Link to="/" className="hover:text-primary shrink-0">
              {language === 'bn' ? 'হোম' : 'Home'}
            </Link>
            <ChevronRight className="w-4 h-4 shrink-0" />
            <Link to="/categories" className="hover:text-primary shrink-0">
              {language === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            </Link>
            {categoryPath.map((cat, i) => (
              <React.Fragment key={cat._id || cat.slug}>
                <ChevronRight className="w-4 h-4 shrink-0" />
                {i === categoryPath.length - 1 ? (
                  <span className="font-medium text-foreground">{getCatName(cat)}</span>
                ) : (
                  <Link to={`/category/${cat.slug}`} className="hover:text-primary shrink-0">
                    {getCatName(cat)}
                  </Link>
                )}
              </React.Fragment>
            ))}
            {/* Fallback: if context tree hasn't loaded yet, show current category name */}
            {categoryPath.length === 0 && category && (
              <>
                <ChevronRight className="w-4 h-4 shrink-0" />
                <span className="font-medium text-foreground">{getCatName(category)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Category Banner */}
      {category.banner && (
        <div className="w-full h-40 md:h-56 overflow-hidden">
          <img
            src={getImageUrl(category.banner)}
            alt={`${category.name} banner`}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="container mx-auto px-4 py-8">
        {/* Two-column layout: sidebar tree + main content */}
        <div className="flex gap-6 items-start">

          {/* ── Sidebar: full category tree ── */}
          <aside className="hidden lg:block w-60 xl:w-64 shrink-0 sticky top-4">
            <CategoryTree
              categories={categories}
              activeSlug={slug}
              title={language === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            />
          </aside>

          {/* ── Main content ── */}
          <div className="flex-1 min-w-0">
            {/* Category Header */}
            <div className="flex items-center gap-4 mb-8">
              {category.image && (
                <img
                  src={getImageUrl(category.image)}
                  alt={category.name}
                  className="w-16 h-16 rounded-xl object-contain border border-border bg-card p-1"
                />
              )}
              {!category.image && category.icon && (
                <div className="w-16 h-16 rounded-xl border border-border bg-card flex items-center justify-center">
                  <CategoryIcon icon={category.icon} image={category.image} name={category.name} className="w-10 h-10" />
                </div>
              )}
              <div>
                <h1 className="text-3xl font-bold">{getCatName(category)}</h1>
                {category.description && (
                  <p className="text-muted-foreground mt-1">{category.description}</p>
                )}
              </div>
            </div>

            {/* Products Toolbar */}
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <h2 className="text-lg font-bold" aria-live="polite" data-testid="result-count">
                {language === 'bn'
                  ? `"${getCatName(category)}" এ ${found}টি পণ্য পাওয়া গেছে`
                  : `${found} ${found === 1 ? 'item' : 'items'} found for "${getCatName(category)}"`}
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Sort */}
                <select
                  aria-label="Sort products"
                  value={sort}
                  onChange={(e) => { setSort(e.target.value); setPage(1); }}
                  className="px-3 py-1.5 border border-border rounded-md bg-background text-sm"
                >
                  {isTrending && (
                    <option value="featured">
                      {language === 'bn' ? 'বাছাই করা ক্রম' : 'Featured'}
                    </option>
                  )}
                  <option value="newest">
                    {language === 'bn' ? 'নতুন আগে' : 'Newest First'}
                  </option>
                  <option value="name">
                    {language === 'bn' ? 'নাম A–Z' : 'Name A–Z'}
                  </option>
                  <option value="price-low">
                    {language === 'bn' ? 'দাম: কম থেকে বেশি' : 'Price: Low to High'}
                  </option>
                  <option value="price-high">
                    {language === 'bn' ? 'দাম: বেশি থেকে কম' : 'Price: High to Low'}
                  </option>
                </select>
              </div>
            </div>

            {products.length > 0 && (
              <CategoryFilters facets={facets} filters={filters} language={language} onChange={(next) => { setFilters(next); setPage(1); }} />
            )}

            {/* Products Grid */}
            {displayedProducts.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageProducts.map((product) => (
                  <ProductCard key={product._id} product={product} />
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="text-6xl mb-4">📦</div>
                <h3 className="text-xl font-semibold mb-2">
                  {language === 'bn' ? 'কোনো পণ্য পাওয়া যায়নি' : 'No Products Found'}
                </h3>
                <p className="text-muted-foreground">
                  {activeFilterCount(filters)
                    ? (language === 'bn' ? 'ফিল্টার পরিবর্তন করে চেষ্টা করুন' : 'Try removing some filters')
                    : (language === 'bn' ? 'এই ক্যাটাগরিতে শীঘ্রই পণ্য আসবে' : 'Check back later for new products in this category')}
                </p>
              </div>
            )}

            {pages > 1 && (
              <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-3 text-sm">
                <button type="button" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40">
                  {language === 'bn' ? 'আগের' : 'Previous'}
                </button>
                <span>{currentPage} / {pages}</span>
                <button type="button" disabled={currentPage === pages} onClick={() => goToPage(currentPage + 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40">
                  {language === 'bn' ? 'পরের' : 'Next'}
                </button>
              </nav>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CategoryPage;
