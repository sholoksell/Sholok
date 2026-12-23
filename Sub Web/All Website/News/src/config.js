// Single place to change the Vendor Portal address.
// The platform spec requires https://sholok.news.vendor; override at build time with VITE_VENDOR_PORTAL_URL if the host differs.
export const VENDOR_PORTAL_URL = (import.meta.env.VITE_VENDOR_PORTAL_URL || 'https://sholok.news.vendor').replace(/\/$/, '');
