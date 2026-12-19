import React, { useState, memo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Star, Check } from 'lucide-react';
import { formatPrice, getDiscountPercentage, getImageUrl } from '@/lib/utils';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { wishlistService } from '@/services/wishlistService';
import { toast } from 'sonner';

const ProductCard = memo(({ product }) => {
  const { t, getLocalizedField } = useLanguage();
  const { customer } = useAuth();
  const addToCart = useCartStore((state) => state.addToCart);
  const wishlistHas = useWishlistStore((s) => s.has);
  const wishlistAdd = useWishlistStore((s) => s.add);
  const wishlistRemove = useWishlistStore((s) => s.remove);
  const [isLoading, setIsLoading] = useState(false);
  const [added, setAdded] = useState(false);

  const pid = product._id || product.id;
  const isWishlisted = customer ? wishlistHas(pid) : false;

  const handleAddToCart = useCallback(async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLoading(true);
    const result = await addToCart(product, 1);
    setIsLoading(false);
    if (result.success) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
      toast.success(t('addedToCart'), { description: getLocalizedField(product, 'name') || product.name });
    } else {
      toast.error(result.message || t('failedToAddToCart'));
    }
  }, [product, addToCart, t, getLocalizedField]);

  const handleWishlist = useCallback(async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!customer) { toast.error(t('loginToWishlist')); return; }
    try {
      if (isWishlisted) {
        await wishlistService.remove(pid);
        wishlistRemove(pid);
      } else {
        await wishlistService.add(pid);
        wishlistAdd(pid);
      }
    } catch { toast.error(t('failedToUpdateWishlist')); }
  }, [isWishlisted, customer, pid, t, wishlistAdd, wishlistRemove]);

  const displayPrice = product.price || product.salePrice || product.regularPrice;
  const comparePrice = product.comparePrice || product.regularPrice;
  const discount = getDiscountPercentage(comparePrice, displayPrice);
  const productImage = product.image || product.images?.[0] || product.thumbnail || '';
  const productName = getLocalizedField(product, 'name') || product.name;
  const unit = product.unit || product.unitType || 'Per Piece';
  const minQty = product.minOrderQuantity || product.minQty;
  const brandName = product.brand || product.brandName || '';
  const rating = product.rating || product.averageRating || 0;
  const reviewCount = product.reviewCount || product.numReviews || 0;
  const stars = Math.round(rating);

  const takaOff = comparePrice && displayPrice ? Math.round(comparePrice - displayPrice) : 0;

  return (
    <Link to={`/product/${product.slug || product._id || product.id}`} className="block h-full">
      <article className="group relative flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_14px_34px_-14px_rgba(93,0,150,0.3)]">

        {/* Discount Badge */}
        {takaOff > 0 && (
          <span className="absolute left-2.5 top-2.5 z-10 rounded-md bg-sale px-2 py-0.5 text-[11px] font-bold text-white">
            {formatPrice(takaOff)} OFF
          </span>
        )}
        {!takaOff && discount > 0 && (
          <span className="absolute left-2.5 top-2.5 z-10 rounded-md bg-sale px-2 py-0.5 text-[11px] font-bold text-white">
            {discount}% OFF
          </span>
        )}

        {/* Wishlist heart */}
        <button
          onClick={handleWishlist}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-2.5 top-2.5 z-10 grid h-8 w-8 place-items-center rounded-full border border-border bg-white shadow-sm transition-colors hover:border-sale hover:bg-sale-soft"
        >
          <Heart className={`h-4 w-4 transition-colors ${isWishlisted ? 'fill-sale text-sale' : 'text-gray-400 group-hover:text-sale'}`} />
        </button>

        {/* Product Image */}
        <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-white p-3 sm:p-4">
          {productImage ? (
            <img
              src={getImageUrl(productImage)}
              alt={productName}
              className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-105"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.currentTarget.src = ''; e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <div className="flex items-center justify-center w-full h-full text-gray-300">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          )}

          {/* Out of stock overlay */}
          {product.stock === 0 && (
            <div className="absolute inset-x-0 bottom-0 bg-gray-900/70 py-1 text-center text-xs font-semibold text-white">
              {t('outOfStock')}
            </div>
          )}
        </div>

        {/* Card Body */}
        <div className="flex flex-1 flex-col gap-1.5 border-t border-border p-2.5 sm:p-3">
          {/* Brand name */}
          <span className="min-h-[14px] truncate text-[11px] uppercase tracking-wide text-muted-foreground">
            {brandName}
          </span>

          {/* Product Name */}
          <h3 className="line-clamp-2 min-h-[2.5rem] break-words text-[13px] font-semibold leading-5 text-foreground transition-colors group-hover:text-primary sm:text-sm">
            {productName}
          </h3>

          {/* Rating */}
          {rating > 0 ? (
            <div className="flex items-center gap-1 text-xs text-muted-foreground" aria-label={`Rated ${Number(rating).toFixed(1)} out of 5`}>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span className="font-semibold text-foreground">{Number(rating).toFixed(1)}</span>
              {reviewCount > 0 && <span>({reviewCount})</span>}
            </div>
          ) : <div className="h-4" />}

          {/* Price */}
          <div className="mt-auto pt-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-base font-bold text-primary">{formatPrice(displayPrice)}</span>
              {comparePrice && comparePrice > displayPrice && (
                <>
                  <span className="text-xs text-muted-foreground line-through">{formatPrice(comparePrice)}</span>
                  {discount > 0 && <span className="text-xs font-semibold text-sale">-{discount}%</span>}
                </>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {unit}{minQty ? ` (Min. ${minQty})` : ''}
            </p>
          </div>

          {/* Add to Cart — same height, width and position on every card */}
          <button
            type="button"
            className={`mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-full border text-xs font-bold transition-all duration-200 sm:text-[13px] disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground ${
              added
                ? 'border-sale bg-sale text-white'
                : 'border-primary text-primary hover:border-sale hover:bg-sale hover:text-white focus-visible:border-sale focus-visible:bg-sale focus-visible:text-white'
            }`}
            onClick={handleAddToCart}
            disabled={isLoading || product.stock === 0}
            aria-live="polite"
          >
            {isLoading ? (
              <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : added ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            )}
            {isLoading ? t('adding') : product.stock === 0 ? t('outOfStock') : added ? 'Added' : t('addToBagBtn')}
          </button>
        </div>
      </article>
    </Link>
  );
});

ProductCard.displayName = 'ProductCard';

export default ProductCard;
