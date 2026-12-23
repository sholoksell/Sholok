const multer = require('multer');
const sharp = require('sharp');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads', 'news');
// Verification documents live OUTSIDE every web root and are only streamed through authenticated admin endpoints.
const PRIVATE_DIR = process.env.VENDOR_PRIVATE_DIR || path.join(__dirname, '..', 'private-uploads', 'vendor-docs');
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

const IMG_MAX = 8 * 1024 * 1024;
const DOC_MAX = 5 * 1024 * 1024;
const VIDEO_MAX = (parseInt(process.env.VENDOR_VIDEO_MAX_MB, 10) || 40) * 1024 * 1024;
const IMG_FORMATS = { jpeg: 'jpg', png: 'png', webp: 'webp' };

fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });

function memUpload(maxBytes, files = 1) {
  return multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files, fields: 40, fieldSize: 400 * 1024 } });
}

function runMulter(mw, req, res) {
  return new Promise((resolve, reject) => mw(req, res, (err) => (err ? reject(err) : resolve())));
}

function multerMessage(err, maxMb) {
  if (err.code === 'LIMIT_FILE_SIZE') return { status: 413, message: `File is too large (max ${maxMb} MB).` };
  if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') return { status: 400, message: 'Unexpected file field.' };
  return { status: 400, message: err.message || 'Upload failed' };
}

function writeAtomic(target, buf, mode = 0o644) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, buf, { mode });
  fs.renameSync(tmp, target);
}

// Re-encode every image (strips metadata / polyglot payloads) after verifying the REAL content type.
async function saveVendorImage(vendorId, buffer, prefix = 'img') {
  let meta;
  try { meta = await sharp(buffer, { failOn: 'error', limitInputPixels: 100e6 }).metadata(); }
  catch { throw Object.assign(new Error('This file is not a valid image.'), { status: 415 }); }
  const ext = IMG_FORMATS[meta.format];
  if (!ext) throw Object.assign(new Error('Only JPG, PNG and WebP images are allowed.'), { status: 415 });
  if (!meta.width || !meta.height || meta.width < 100 || meta.height < 100) throw Object.assign(new Error('Image is too small (minimum 100×100 px).'), { status: 422 });
  if (meta.width > 10000 || meta.height > 10000) throw Object.assign(new Error('Image is too large (maximum 10000×10000 px).'), { status: 422 });
  let pipe = sharp(buffer, { failOn: 'error' }).rotate();
  pipe = ext === 'jpg' ? pipe.jpeg({ quality: 90 }) : ext === 'png' ? pipe.png() : pipe.webp({ quality: 90 });
  const out = await pipe.toBuffer({ resolveWithObject: true });
  const hash = crypto.createHash('sha256').update(out.data).digest('hex').slice(0, 20);
  const filename = `${prefix}_${hash}.${ext}`;
  writeAtomic(path.join(UPLOAD_DIR, 'vendor', String(vendorId), filename), out.data);
  return {
    kind: 'image', filename, size: out.data.length, width: out.info.width, height: out.info.height,
    mime: `image/${meta.format}`, url: `${BASE_URL}/news-uploads/vendor/${vendorId}/${filename}`,
  };
}

function sniffVideo(buf) {
  if (buf.length > 12 && buf.slice(4, 8).toString('latin1') === 'ftyp') return { ext: 'mp4', mime: 'video/mp4' };
  if (buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ext: 'webm', mime: 'video/webm' };
  return null;
}

function saveVendorVideo(vendorId, buffer) {
  const v = sniffVideo(buffer);
  if (!v) throw Object.assign(new Error('Only MP4 or WebM videos are allowed.'), { status: 415 });
  const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 20);
  const filename = `vid_${hash}.${v.ext}`;
  writeAtomic(path.join(UPLOAD_DIR, 'vendor', String(vendorId), filename), buffer);
  return { kind: 'video', filename, size: buffer.length, width: null, height: null, mime: v.mime, url: `${BASE_URL}/news-uploads/vendor/${vendorId}/${filename}` };
}

function sniffDoc(buf) {
  if (buf.length > 5 && buf.slice(0, 5).toString('latin1') === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  return null;
}

function saveVendorDocument(vendorKey, buffer) {
  const d = sniffDoc(buffer);
  if (!d) throw Object.assign(new Error('Verification document must be a PDF, JPG or PNG file.'), { status: 415 });
  const filename = `${crypto.randomBytes(16).toString('hex')}.${d.ext}`;
  const dir = path.join(PRIVATE_DIR, String(vendorKey));
  writeAtomic(path.join(dir, filename), buffer, 0o600);
  return { filename, mime: d.mime, size: buffer.length, dir: String(vendorKey) };
}

function privateDocPath(vendorId, filename) {
  const p = path.join(PRIVATE_DIR, String(vendorId), path.basename(filename));
  return p;
}

function removeVendorFile(vendorId, filename) {
  try { fs.unlinkSync(path.join(UPLOAD_DIR, 'vendor', String(vendorId), path.basename(filename))); } catch { /* already gone */ }
}

module.exports = {
  UPLOAD_DIR, PRIVATE_DIR, IMG_MAX, DOC_MAX, VIDEO_MAX, memUpload, runMulter, multerMessage,
  saveVendorImage, saveVendorVideo, saveVendorDocument, privateDocPath, removeVendorFile,
};
