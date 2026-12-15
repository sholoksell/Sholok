import { useEffect, useState } from "react";
import { X, Search, ShoppingBag } from "lucide-react";

interface SearchResult {
  id: number;
  name: string;
  slug: string;
  price: string | null;
  imageUrl: string;
  score: number;
}

interface Props {
  file: File | null;
  onClose: () => void;
}

const SEARCH_API = "https://sholok.com/image-search-api/search";
const SHOP_BASE = "https://shopping.sholok.com";

export function ImageSearchModal({ file, onClose }: Props) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setResults([]);
    setError(null);
    setLoading(true);

    const form = new FormData();
    form.append("image", file);

    let cancelled = false;
    fetch(SEARCH_API, { method: "POST", body: form })
      .then(r => r.json())
      .then(data => {
        if (!cancelled) {
          setResults(data.results ?? []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Search failed. Please try again.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="bg-card rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground" />
            <span className="font-semibold text-sm">Visual Search</span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preview + results */}
        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {/* Uploaded image preview */}
          {previewUrl && (
            <div className="flex justify-center">
              <img
                src={previewUrl}
                alt="Query"
                className="w-28 h-28 object-cover rounded-xl border border-border shadow-sm"
              />
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center gap-3 py-6">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              <p className="text-sm text-muted-foreground">Finding similar products…</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <p className="text-sm text-destructive text-center py-4">{error}</p>
          )}

          {/* No results */}
          {!loading && !error && results.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
              <ShoppingBag className="w-10 h-10 opacity-30" />
              <p className="text-sm">No visually similar products found.</p>
              <p className="text-xs opacity-70">Try a clearer or closer photo.</p>
            </div>
          )}

          {/* Results grid */}
          {!loading && results.length > 0 && (
            <>
              <p className="text-xs text-muted-foreground">
                {results.length} similar product{results.length > 1 ? "s" : ""} found
              </p>
              <div className="grid grid-cols-2 gap-3">
                {results.map(r => (
                  <a
                    key={r.id}
                    href={`${SHOP_BASE}/product/${r.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col rounded-xl border border-border overflow-hidden hover:border-primary transition-colors"
                    onClick={onClose}
                  >
                    <div className="aspect-square bg-muted overflow-hidden">
                      <img
                        src={r.imageUrl}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        loading="lazy"
                        onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium line-clamp-2 leading-tight">{r.name}</p>
                      {r.price && (
                        <p className="text-xs text-primary font-semibold mt-1">৳{Number(r.price).toLocaleString()}</p>
                      )}
                    </div>
                  </a>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border">
          <button
            onClick={onClose}
            className="w-full py-2 rounded-lg bg-muted text-muted-foreground text-sm font-medium hover:bg-muted/80 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
