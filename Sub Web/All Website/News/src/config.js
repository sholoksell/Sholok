// Single place to change the Vendor Portal address.
// Vendor Portal host (approved hostname: news-vendor.sholok.com; the spec name sholok.news.vendor is not a resolvable TLD); override at build time with VITE_VENDOR_PORTAL_URL if the host differs.
export const VENDOR_PORTAL_URL = (import.meta.env.VITE_VENDOR_PORTAL_URL || 'https://news-vendor.sholok.com').replace(/\/$/, '');
