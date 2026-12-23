// Vendor Portal API client → Sholok News backend (/news-api/vendor/*). The vendor identity always comes from the token.
const BASE = import.meta.env.VITE_API_BASE || '/news-api';
const TOKEN_KEY = 'sholok-vendor-token';

export const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; this.code = (data && data.code) || null; this.errors = (data && data.errors) || null; }
}

function handleAuthFailure(status, data, authed) {
  if (!authed) return;
  if (status === 401 || (status === 403 && data && /^VENDOR_/.test(data.code || ''))) {
    clearToken();
    window.dispatchEvent(new CustomEvent('vendor-auth-expired', { detail: data }));
  }
}

async function parse(res) {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('json')) return res.json().catch(() => ({}));
  return {};
}

async function req(method, path, { body, form, authed = true } = {}) {
  const headers = {};
  if (authed && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let payload;
  if (form) payload = form; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(`${BASE}${path}`, { method, headers, body: payload }); }
  catch { throw new ApiError('Network error. Check your connection and try again.', 0); }
  const data = await parse(res);
  if (!res.ok) {
    handleAuthFailure(res.status, data, authed);
    throw new ApiError(data.message || (res.status === 413 ? 'The file is too large.' : `Request failed (${res.status})`), res.status, data);
  }
  return data;
}

// multipart upload with progress
function upload(path, form, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    if (getToken()) xhr.setRequestHeader('Authorization', `Bearer ${getToken()}`);
    xhr.timeout = 180000;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => reject(new ApiError('Network error while uploading.', 0));
    xhr.ontimeout = () => reject(new ApiError('Upload timed out. Please try again.', 0));
    xhr.onload = () => {
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch { /* proxy page */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      handleAuthFailure(xhr.status, data, true);
      reject(new ApiError(data.message || (xhr.status === 413 ? 'The file is too large.' : `Upload failed (${xhr.status})`), xhr.status, data));
    };
    xhr.send(form);
  });
}

export const api = {
  get: (p) => req('GET', p),
  post: (p, body) => req('POST', p, { body }),
  put: (p, body) => req('PUT', p, { body }),
  del: (p) => req('DELETE', p),
  public: { get: (p) => req('GET', p, { authed: false }), post: (p, body) => req('POST', p, { body, authed: false }), form: (p, form) => req('POST', p, { form, authed: false }) },
  upload,
};

export const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null && v !== 'all') p.set(k, v); }); const s = p.toString(); return s ? `?${s}` : ''; };
