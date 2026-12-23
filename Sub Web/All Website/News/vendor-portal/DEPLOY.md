# Sholok News — Vendor Portal

Standalone React/Vite SPA (own hostname, served from the web-root `/`). It talks to the existing News backend
(`Sub Web/All Website/News/admin/backend`, routes `/vendor/*`) through `/news-api` and loads vendor images from `/news-uploads`.

## Build
    npm ci && npm run build        # output: dist/
Optional env at build time: `VITE_API_BASE` (default `/news-api`), `VITE_NEWS_SITE_URL` (default `/news/`).

## Hosting (needs a real DNS name — see report)
Live host: https://news-vendor.sholok.com (the spec name sholok.news.vendor is not a resolvable TLD). DNS A record is in /etc/bind/zones/db.sholok.com; nginx vhost /etc/nginx/sites-available/news-vendor.sholok.com; SSL via certbot.
Once a real hostname exists (A record -> the VPS), add an nginx server block:

    server {
        listen 443 ssl http2;
        server_name <PORTAL_HOST>;
        # ssl_certificate ... (certbot)
        root /var/www/sholok-vendor-portal;
        index index.html;
        client_max_body_size 50m;                 # vendor media / optional video uploads
        location / { try_files $uri /index.html; }
        location /news-api/ { proxy_pass http://127.0.0.1:5002/; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
        location ^~ /news-uploads/ { alias /var/www/sholok/news/news-uploads/; expires 30d; add_header X-Content-Type-Options nosniff; }
    }

Backend env (never commit): `VENDOR_PRIVATE_DIR` (verification documents, outside any web root),
`VENDOR_PORTAL_URL` (used for admin-issued password-reset links), `VENDOR_PORTAL_ORIGIN` (extra CORS origin, comma list),
optional `VENDOR_JWT_SECRET`, `VENDOR_VIDEO_MAX_MB`.
