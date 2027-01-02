const express = require('express');
const router = express.Router();
const { applyDeals } = require('../lib/flashDeals');
const { fmtProduct } = require('./products');
const pool = require('../db');
const authMiddleware = require('../middleware/auth');

// ── Category ancestor resolution ──────────────────────────────
let _catCache = null;
let _catCacheTime = 0;
async function getCatMap() {
  const now = Date.now();
  if (_catCache && now - _catCacheTime < 60000) return _catCache;
  const [rows] = await pool.query('SELECT id, name, parent_id, level FROM categories WHERE deleted_at IS NULL');
  const map = {};
  rows.forEach(c => { map[String(c.id)] = c; });
  _catCache = map;
  _catCacheTime = now;
  return map;
}
function getAncestors(catId, catMap) {
  const result = [];
  let cur = catMap[String(catId)];
  let safety = 8;
  while (cur && safety-- > 0) {
    result.unshift({ id: cur.id, name: cur.name, level: Number(cur.level) });
    cur = cur.parent_id ? catMap[String(cur.parent_id)] : null;
  }
  return result;
}

// ── Format live product row ───────────────────────────────────
function fmtProd(r, ancestors) {
  return {
    id: r.id, name: r.name, sku: r.sku,
    regularPrice: Number(r.regular_price),
    salePrice: r.sale_price != null ? Number(r.sale_price) : null,
    stock: Number(r.stock), lowStockThreshold: Number(r.low_stock_threshold || 5),
    thumbnail: r.thumbnail || null, status: r.status,
    brandName: r.brand_name || '',
    categoryId: r.category_id, categoryName: r.cat_name || '',
    mainCategoryName: ancestors[0]?.name || r.cat_name || '',
    subCategoryName: ancestors.length >= 2 ? ancestors[1].name : '',
  };
}

// ─────────────────────────────────────────────────────────────
// GET /api/trending-now — selection with live product data
// ─────────────────────────────────────────────────────────────
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT tns.id, tns.product_id, tns.display_order, tns.is_published, tns.added_at, tns.published_at,
              p.name, p.sku, p.regular_price, p.sale_price, p.stock, p.low_stock_threshold,
              p.thumbnail, p.status, p.category_id, c.name AS cat_name, b.name AS brand_name
       FROM trending_now_selections tns
       JOIN products p ON p.id = tns.product_id AND p.deleted_at IS NULL
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       ORDER BY tns.display_order ASC, tns.added_at ASC`
    );
    const [[config]] = await pool.query('SELECT max_display FROM trending_now_config WHERE id=1');
    const catMap = await getCatMap();
    const items = rows.map(r => ({
      selectionId: r.id,
      productId: r.product_id,
      displayOrder: r.display_order,
      isPublished: !!r.is_published,
      addedAt: r.added_at,
      publishedAt: r.published_at,
      product: fmtProd(r, getAncestors(r.category_id, catMap)),
    }));
    res.json({ items, maxDisplay: config?.max_display ?? 18 });
  } catch (err) {
    console.error('GET /trending-now:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/trending-now/published — for frontend
// ─────────────────────────────────────────────────────────────
router.get('/published', async (req, res) => {
  try {
    const [[config]] = await pool.query('SELECT max_display FROM trending_now_config WHERE id=1');
    const limit = config?.max_display ?? 18;
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug, tns.display_order
       FROM trending_now_selections tns
       JOIN products p ON p.id = tns.product_id AND p.deleted_at IS NULL
         AND p.status IN ('active','published') AND p.stock > 0
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE tns.is_published = 1
       ORDER BY tns.display_order ASC, tns.id ASC LIMIT ?`,
      [limit]
    );
    const items = [];
    for (const r of rows) items.push({ ...(await fmtProduct(r, true)), displayOrder: r.display_order });
    await applyDeals(items);
    res.set('Cache-Control', 'no-store');
    res.json({ items });
  } catch (err) {
    console.error('GET /trending-now/published:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/trending-now/meta — categories and brands
// ─────────────────────────────────────────────────────────────
router.get('/meta', authMiddleware, async (req, res) => {
  try {
    const [categories] = await pool.query(
      `SELECT id, name, parent_id, level FROM categories
       WHERE is_active=1 AND deleted_at IS NULL ORDER BY level ASC, sort_order ASC, name ASC`
    );
    const [brands] = await pool.query('SELECT id, name FROM brands WHERE is_active=1 ORDER BY name ASC');
    const mainCategoryCount = categories.filter(c => Number(c.level) === 1).length;
    const [[config]] = await pool.query('SELECT max_display FROM trending_now_config WHERE id=1');
    const [[{ totalProducts }]] = await pool.query(
      `SELECT COUNT(*) AS totalProducts FROM products WHERE status IN ('active','published') AND deleted_at IS NULL`
    );
    res.json({ categories, brands, mainCategoryCount, maxDisplay: config?.max_display ?? 18, totalProducts: Number(totalProducts) });
  } catch (err) {
    console.error('GET /trending-now/meta:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/trending-now/products — browse catalog with filters
// ─────────────────────────────────────────────────────────────
router.get('/products', authMiddleware, async (req, res) => {
  try {
    const {
      name='', sku='', mainCategoryId='', subcategoryId='', thirdCategoryId='', fourthCategoryId='',
      brandId='', status='', priceMin='', priceMax='', stockAvailability='',
      page=1, limit=24,
    } = req.query;
    const offset = (Number(page)-1)*Number(limit);
    const where = ["p.deleted_at IS NULL"];
    const params = [];

    if (status) { where.push('p.status=?'); params.push(status); }
    else { where.push("p.status IN ('active','published')"); }

    if (name) { where.push('(p.name LIKE ? OR p.name_bn LIKE ?)'); params.push(`%${name}%`, `%${name}%`); }
    if (sku)  { where.push('p.sku LIKE ?'); params.push(`%${sku}%`); }

    const catId = fourthCategoryId || thirdCategoryId || subcategoryId || mainCategoryId;
    if (catId) {
      if (fourthCategoryId) { where.push('p.category_id=?'); params.push(Number(catId)); }
      else {
        where.push(`p.category_id IN (
          WITH RECURSIVE s AS (SELECT id FROM categories WHERE id=?
            UNION ALL SELECT c.id FROM categories c JOIN s ON c.parent_id=s.id)
          SELECT id FROM s)`);
        params.push(Number(catId));
      }
    }
    if (brandId)  { where.push('p.brand_id=?'); params.push(Number(brandId)); }
    if (priceMin!=='') { where.push('p.regular_price>=?'); params.push(Number(priceMin)); }
    if (priceMax!=='') { where.push('p.regular_price<=?'); params.push(Number(priceMax)); }
    if (stockAvailability==='in_stock')    { where.push('p.stock>0'); }
    else if (stockAvailability==='low_stock')  { where.push('p.stock>0 AND p.stock<=COALESCE(p.low_stock_threshold,5)'); }
    else if (stockAvailability==='out_of_stock'){ where.push('p.stock<=0'); }

    const whereStr = 'WHERE ' + where.join(' AND ');
    const catMap = await getCatMap();

    const [rows] = await pool.query(
      `SELECT p.id, p.name, p.sku, p.regular_price, p.sale_price, p.stock, p.low_stock_threshold,
              p.thumbnail, p.status, p.brand_id, p.category_id, c.name AS cat_name, b.name AS brand_name,
              (SELECT 1 FROM trending_now_selections tns WHERE tns.product_id=p.id LIMIT 1) AS is_selected
       FROM products p
       LEFT JOIN categories c ON c.id=p.category_id
       LEFT JOIN brands b ON b.id=p.brand_id
       ${whereStr} ORDER BY p.name ASC LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );
    const [[{total}]] = await pool.query(`SELECT COUNT(*) AS total FROM products p ${whereStr}`, params);

    const items = rows.map(r => ({
      ...fmtProd(r, getAncestors(r.category_id, catMap)),
      isSelected: !!r.is_selected,
    }));
    res.json({ items, total: Number(total) });
  } catch (err) {
    console.error('GET /trending-now/products:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/trending-now/history — update history
// ─────────────────────────────────────────────────────────────
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const { page=1, limit=20 } = req.query;
    const offset = (Number(page)-1)*Number(limit);
    const [rows] = await pool.query(
      'SELECT * FROM trending_now_history ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [Number(limit), offset]
    );
    const [[{total}]] = await pool.query('SELECT COUNT(*) AS total FROM trending_now_history');
    res.json({ items: rows, total: Number(total) });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET/PUT /api/trending-now/config
// ─────────────────────────────────────────────────────────────
router.get('/config', authMiddleware, async (req, res) => {
  const [[cfg]] = await pool.query('SELECT * FROM trending_now_config WHERE id=1');
  res.json(cfg ?? { max_display: 18 });
});
router.put('/config', authMiddleware, async (req, res) => {
  const { maxDisplay } = req.body;
  if (!Number.isInteger(Number(maxDisplay)) || Number(maxDisplay) < 1 || Number(maxDisplay) > 100)
    return res.status(400).json({ message: 'maxDisplay must be 1-100' });
  await pool.query('UPDATE trending_now_config SET max_display=? WHERE id=1', [Number(maxDisplay)]);
  await pool.query(`INSERT INTO trending_now_history (action, details) VALUES ('config_update', ?)`,
    [JSON.stringify({ maxDisplay: Number(maxDisplay) })]);
  res.json({ maxDisplay: Number(maxDisplay) });
});

// ─────────────────────────────────────────────────────────────
// POST /api/trending-now/select — add product to selection
// ─────────────────────────────────────────────────────────────
router.post('/select', authMiddleware, async (req, res) => {
  try {
    const { productId } = req.body;
    if (!productId) return res.status(400).json({ message: 'productId required' });
    const [[p]] = await pool.query('SELECT id FROM products WHERE id=? AND deleted_at IS NULL', [productId]);
    if (!p) return res.status(404).json({ message: 'Product not found' });

    const [[cfg]] = await pool.query('SELECT max_display FROM trending_now_config WHERE id=1');
    const maxDisplay = cfg?.max_display ?? 18;
    const [[{cnt}]] = await pool.query('SELECT COUNT(*) AS cnt FROM trending_now_selections');
    if (Number(cnt) >= maxDisplay) return res.status(400).json({ message: `Maximum ${maxDisplay} products allowed` });

    const [[{maxOrder}]] = await pool.query('SELECT COALESCE(MAX(display_order),0) AS maxOrder FROM trending_now_selections');
    const [inserted] = await pool.query(
      'INSERT IGNORE INTO trending_now_selections (product_id, display_order) VALUES (?,?)',
      [productId, Number(maxOrder)+1]
    );
    if (!inserted.affectedRows) return res.status(409).json({ message: 'This product is already in Trending Now' });
    await pool.query(`INSERT INTO trending_now_history (action, product_count, details) VALUES ('select', 1, ?)`,
      [JSON.stringify({ productId })]);
    res.json({ message: 'Product added to Trending Now' });
  } catch (err) {
    console.error('POST /trending-now/select:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/trending-now/select/:productId — remove from selection
// ─────────────────────────────────────────────────────────────
router.delete('/select/:productId', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM trending_now_selections WHERE product_id=?', [req.params.productId]);
    await pool.query(`INSERT INTO trending_now_history (action, product_count, details) VALUES ('deselect', 1, ?)`,
      [JSON.stringify({ productId: Number(req.params.productId) })]);
    res.json({ message: 'Removed from Trending Now' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/trending-now/bulk-select
// ─────────────────────────────────────────────────────────────
router.post('/bulk-select', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { productIds = [] } = req.body;
    if (!productIds.length) return res.status(400).json({ message: 'productIds required' });

    const [[cfg]] = await conn.query('SELECT max_display FROM trending_now_config WHERE id=1');
    const maxDisplay = cfg?.max_display ?? 18;
    const [[{cnt}]] = await conn.query('SELECT COUNT(*) AS cnt FROM trending_now_selections');
    const available = maxDisplay - Number(cnt);
    const toAdd = productIds.slice(0, available);
    if (!toAdd.length) return res.status(400).json({ message: 'Selection is full' });

    const [[{maxOrder}]] = await conn.query('SELECT COALESCE(MAX(display_order),0) AS maxOrder FROM trending_now_selections');
    let order = Number(maxOrder);
    await conn.beginTransaction();
    for (const pid of toAdd) {
      await conn.query('INSERT IGNORE INTO trending_now_selections (product_id, display_order) VALUES (?,?)', [pid, ++order]);
    }
    await conn.query(`INSERT INTO trending_now_history (action, product_count, details) VALUES ('bulk_select', ?, ?)`,
      [toAdd.length, JSON.stringify({ productIds: toAdd })]);
    await conn.commit();
    res.json({ added: toAdd.length, skipped: productIds.length - toAdd.length });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: 'Server error' });
  } finally { conn.release(); }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/trending-now/bulk-select — bulk deselect
// ─────────────────────────────────────────────────────────────
router.delete('/bulk-select', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { productIds = [] } = req.body;
    if (!productIds.length) return res.status(400).json({ message: 'productIds required' });
    await conn.beginTransaction();
    const ph = productIds.map(() => '?').join(',');
    await conn.query(`DELETE FROM trending_now_selections WHERE product_id IN (${ph})`, productIds);
    await conn.query(`INSERT INTO trending_now_history (action, product_count, details) VALUES ('bulk_deselect', ?, ?)`,
      [productIds.length, JSON.stringify({ productIds })]);
    await conn.commit();
    res.json({ removed: productIds.length });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: 'Server error' });
  } finally { conn.release(); }
});

// ─────────────────────────────────────────────────────────────
// POST /api/trending-now/reorder — set full display order
// ─────────────────────────────────────────────────────────────
router.post('/reorder', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { productIds } = req.body;
    if (!Array.isArray(productIds)) return res.status(400).json({ message: 'productIds array required' });
    await conn.beginTransaction();
    for (let i = 0; i < productIds.length; i++) {
      await conn.query('UPDATE trending_now_selections SET display_order=? WHERE product_id=?', [i+1, productIds[i]]);
    }
    await conn.query(`INSERT INTO trending_now_history (action, details) VALUES ('reorder', ?)`,
      [JSON.stringify({ productIds })]);
    await conn.commit();
    res.json({ message: 'Order updated' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: 'Server error' });
  } finally { conn.release(); }
});

// ─────────────────────────────────────────────────────────────
// POST /api/trending-now/publish — publish current selection
// ─────────────────────────────────────────────────────────────
router.post('/publish', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Validate: only publish products that are active/published and in stock
    const [rows] = await conn.query(
      `SELECT tns.product_id FROM trending_now_selections tns
       JOIN products p ON p.id=tns.product_id AND p.deleted_at IS NULL
         AND p.status IN ('active','published')
       ORDER BY tns.display_order ASC`
    );
    const validIds = rows.map(r => r.product_id);
    // Unpublish all first
    await conn.query('UPDATE trending_now_selections SET is_published=0, published_at=NULL');
    // Publish valid ones
    if (validIds.length) {
      const ph = validIds.map(() => '?').join(',');
      await conn.query(
        `UPDATE trending_now_selections SET is_published=1, published_at=NOW() WHERE product_id IN (${ph})`,
        validIds
      );
    }
    const [[{totalSelected}]] = await conn.query('SELECT COUNT(*) AS totalSelected FROM trending_now_selections');
    await conn.query(
      `INSERT INTO trending_now_history (action, product_count, published_count, details) VALUES ('publish', ?, ?, ?)`,
      [Number(totalSelected), validIds.length, JSON.stringify({ publishedProductIds: validIds })]
    );
    await conn.commit();
    res.json({ published: validIds.length, total: Number(totalSelected) });
  } catch (err) {
    await conn.rollback();
    console.error('POST /trending-now/publish:', err);
    res.status(500).json({ message: 'Server error' });
  } finally { conn.release(); }
});

// POST /api/trending-now/publish/:productId — show one hidden product again
router.post('/publish/:productId', authMiddleware, async (req, res) => {
  try {
    const [result] = await pool.query(
      `UPDATE trending_now_selections tns
         JOIN products p ON p.id = tns.product_id AND p.deleted_at IS NULL AND p.status IN ('active','published')
          SET tns.is_published = 1, tns.published_at = NOW()
        WHERE tns.product_id = ?`, [req.params.productId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'This product cannot be published (not selected or not active).' });
    await pool.query(`INSERT INTO trending_now_history (action, product_count, published_count, details) VALUES ('publish', 1, 1, ?)`,
      [JSON.stringify({ productId: Number(req.params.productId) })]);
    res.json({ message: 'Product published' });
  } catch (err) {
    console.error('POST /trending-now/publish/:productId:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/trending-now/unpublish/:productId
// ─────────────────────────────────────────────────────────────
router.post('/unpublish/:productId', authMiddleware, async (req, res) => {
  try {
    await pool.query('UPDATE trending_now_selections SET is_published=0, published_at=NULL WHERE product_id=?', [req.params.productId]);
    await pool.query(`INSERT INTO trending_now_history (action, product_count, details) VALUES ('unpublish', 1, ?)`,
      [JSON.stringify({ productId: Number(req.params.productId) })]);
    res.json({ message: 'Product unpublished' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
