// Tiny in-memory fixed-window rate limiter (no extra dependency). Per process; the News API runs as one PM2 process.
const buckets = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k); }, 60000).unref();

function rateLimit({ windowMs, max, name, keyFn, message }) {
  return (req, res, next) => {
    const ip = String(req.headers['x-real-ip'] || req.ip || 'x');
    const key = `${name}:${keyFn ? keyFn(req) : ip}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.reset <= now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
    b.count++;
    if (b.count > max) {
      res.setHeader('Retry-After', Math.ceil((b.reset - now) / 1000));
      return res.status(429).json({ message: message || 'Too many requests. Please try again later.' });
    }
    next();
  };
}

module.exports = rateLimit;
