/**
 * Photo search without any outside service: compares the customer's photo with the product photos
 * in uploads/. It recognises the same photo reliably and offers look-alikes; it does not name objects.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const Jimp = require('jimp');

const GRID = 4;

function hsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, max ? d / max : 0, max / 255];
}

/** Pixel size from the file header, so a tiny file that unpacks to a huge picture is never decoded. */
function pixelSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  return null;
}

/** Perceptual hash (shape), colour histogram of the centre (material), coarse colour layout. */
async function describe(input) {
  if (Buffer.isBuffer(input)) {
    const size = pixelSize(input);
    if (!size || size[0] * size[1] > 4e6) throw new Error('unsupported or oversized image');
  }
  const image = await Jimp.read(input);
  if (image.bitmap.width < 32 || image.bitmap.height < 32) throw new Error('image too small');

  const small = image.clone().resize(9, 8).greyscale();
  const hash = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) hash.push(small.bitmap.data[(y * 9 + x) * 4] > small.bitmap.data[(y * 9 + x + 1) * 4] ? 1 : 0);

  const layout = [];
  const grid = image.clone().resize(GRID, GRID);
  for (let i = 0; i < GRID * GRID * 4; i += 4) layout.push(grid.bitmap.data[i], grid.bitmap.data[i + 1], grid.bitmap.data[i + 2]);

  const { width, height } = image.bitmap;
  const centre = image.clone().crop(Math.floor(width * 0.15), Math.floor(height * 0.1), Math.ceil(width * 0.7), Math.ceil(height * 0.8)).resize(64, 64);
  const colours = new Array(12 * 3 * 3).fill(0);
  const data = centre.bitmap.data;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, v] = hsv(data[i], data[i + 1], data[i + 2]);
    colours[Math.min(11, Math.floor(h * 12)) * 9 + Math.min(2, Math.floor(s * 3)) * 3 + Math.min(2, Math.floor(v * 3))] += 1 / (64 * 64);
  }
  return { hash, layout, colours };
}

function measure(a, b) {
  return {
    bits: a.hash.reduce((n, bit, i) => n + (bit !== b.hash[i]), 0), // 0 = same shape
    colour: a.colours.reduce((n, v, i) => n + Math.min(v, b.colours[i]), 0), // 1 = same colours
    layout: a.layout.reduce((n, v, i) => n + Math.abs(v - b.layout[i]), 0) / a.layout.length, // 0 = same layout
  };
}

/** Thresholds calibrated on the live catalog (edited copies) against unrelated news photos. */
const LIMITS = { same: { bits: 10, layout: 18 }, similar: { colour: 0.66, layout: 46, bits: 26 } };

const verdict = m => (m.bits <= LIMITS.same.bits && m.layout <= LIMITS.same.layout ? 'same'
  : m.colour >= LIMITS.similar.colour && m.layout <= LIMITS.similar.layout && m.bits <= LIMITS.similar.bits ? 'similar' : null);

async function compare(query, items, featuresFor) {
  const found = [];
  for (const item of items) {
    const features = await featuresFor(item.file);
    if (!features || !query) continue;
    const m = measure(query, features);
    const level = verdict(m);
    if (level) found.push({ id: item.id, level, score: (level === 'same' ? 10 : 0) + m.colour - m.layout / 100 - m.bits / 100 });
  }
  return found.sort((a, b) => b.score - a.score);
}

/** Runs one job in this process: reads the saved catalog index, adds what is new, compares. */
async function runJob({ image, items, indexFile }) {
  let index = {};
  try { index = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { /* first run */ }
  const fresh = {};
  const save = data => {
    fs.writeFileSync(`${indexFile}.tmp`, JSON.stringify(data));
    fs.renameSync(`${indexFile}.tmp`, indexFile);
  };
  let added = 0;
  const featuresFor = async file => {
    const key = `${file}|${fs.statSync(file).mtimeMs}`;
    if (key in fresh) return fresh[key];
    fresh[key] = key in index ? index[key] : await describe(file).catch(() => null);
    // Saved as it goes, so a job that runs out of time is not started from nothing again.
    if (!(key in index) && ++added % 10 === 0) save({ ...index, ...fresh });
    return fresh[key];
  };
  const query = image ? await describe(Buffer.from(image, 'base64')) : null;
  for (const item of items) await featuresFor(item.file);
  if (Object.keys(fresh).some(key => !(key in index)) || Object.keys(index).length !== Object.keys(fresh).length) {
    save(fresh);
  }
  return compare(query, items, featuresFor);
}

/**
 * Image decoding needs far more memory than the shop API may use (PM2 restarts it at 150 MB),
 * so each job runs in a short-lived child process, one at a time.
 */
function createVisual({ load, indexFile = path.join(__dirname, '../../.photo-index.json') } = {}) {
  if (load) return { match: async (buffer, items) => compare(await load(buffer), items, load), warm: async () => {} };

  let queue = Promise.resolve();
  const inChild = (job, timeout) => new Promise((resolve, reject) => {
    const child = execFile(process.execPath, ['--max-old-space-size=200', __filename], { timeout, maxBuffer: 1e6 },
      (error, stdout) => (error ? reject(new Error(`photo worker: ${String(error.message).slice(-200)}`)) : resolve(JSON.parse(stdout))));
    child.stdin.end(JSON.stringify(job));
  });
  const run = (job, timeout) => {
    const result = queue.then(() => inChild(job, timeout));
    queue = result.catch(() => {});
    return result;
  };
  return {
    match: (buffer, items) => run({ image: buffer.toString('base64'), items, indexFile }, 40000),
    warm: items => run({ items, indexFile }, 300000),
  };
}

module.exports = { createVisual, describe, measure, verdict, pixelSize };

if (require.main === module) {
  let input = '';
  process.stdin.on('data', chunk => { input += chunk; });
  process.stdin.on('end', () => runJob(JSON.parse(input)).then(
    found => process.stdout.write(JSON.stringify(found)),
    error => { console.error(error.message); process.exitCode = 1; },
  ));
}
