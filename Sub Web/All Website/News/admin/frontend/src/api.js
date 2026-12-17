const BASE = '/news-api';

function getToken() { return localStorage.getItem('news_admin_token') || ''; }

async function req(method, path, body, isForm) {
  const headers = { Authorization: `Bearer ${getToken()}` };
  if (!isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: isForm ? body : (body ? JSON.stringify(body) : undefined),
  });
  if (res.status === 401) { localStorage.removeItem('news_admin_token'); window.location.href = '/news/admin328/'; }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

// Multipart upload with progress (fetch cannot report upload progress)
export function uploadImage(file, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('image', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/media/upload`);
    xhr.setRequestHeader('Authorization', `Bearer ${getToken()}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => reject(new Error('Network error while uploading. Check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
    xhr.timeout = 120000;
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* non-JSON (e.g. proxy error page) */ }
      if (xhr.status === 401) { localStorage.removeItem('news_admin_token'); window.location.href = '/news/admin328/'; return; }
      if (xhr.status === 413) return reject(new Error((data && data.message) || 'The image is too large for the server (max 10 MB).'));
      if (xhr.status >= 200 && xhr.status < 300 && data && data.url) return resolve(data);
      reject(new Error((data && data.message) || `Upload failed (HTTP ${xhr.status}).`));
    };
    xhr.send(fd);
  });
}

export const api = {
  get: (path) => req('GET', path),
  post: (path, body) => req('POST', path, body),
  put: (path, body) => req('PUT', path, body),
  del: (path) => req('DELETE', path),
  postForm: (path, form) => req('POST', path, form, true),
  login: (email, password) => req('POST', '/auth/login', { email, password }),
  register: (name, email, password) => req('POST', '/auth/register', { name, email, password }),
  me: () => req('GET', '/auth/me'),
};

export default api;
