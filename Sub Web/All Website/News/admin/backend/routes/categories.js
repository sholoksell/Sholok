const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');

function slugify(s) { return String(s || '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''); }

// Unique slug; Bengali-only names have no latin characters so they fall back to "category"
async function uniqueSlug(base, excludeId = 0) {
  let slug = base || 'category', n = 1;
  while (true) {
    const [[hit]] = await pool.query('SELECT id FROM news_categories WHERE slug=? AND id<>? LIMIT 1', [slug, excludeId]);
    if (!hit) return slug;
    slug = `${base || 'category'}-${++n}`;
  }
}

// GET /categories — always a plain array, with the number of articles per category
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, (SELECT COUNT(*) FROM news_articles a WHERE a.category_id=c.id) AS article_count
       FROM news_categories c ORDER BY c.sort_order ASC, c.id ASC`);
    res.json(rows);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /categories
router.post('/', auth, async (req, res) => {
  try {
    const b = req.body || {};
    const name_en = String(b.name_en || '').trim();
    const name_bn = String(b.name_bn || '').trim();
    if (!name_en && !name_bn) return res.status(400).json({ message: 'A category name (English or Bengali) is required' });
    const en = name_en || name_bn;
    const [[dup]] = await pool.query('SELECT id FROM news_categories WHERE LOWER(name_en)=LOWER(?) OR (?<>\'\' AND name_bn=?) LIMIT 1', [en, name_bn, name_bn]);
    if (dup) return res.status(409).json({ message: 'A category with this name already exists' });
    const slug = await uniqueSlug(slugify(b.slug) || slugify(en));
    const [r] = await pool.query(
      'INSERT INTO news_categories (name_en,name_bn,slug,description_en,description_bn,color,sort_order,is_active,meta_title,meta_description) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [en, name_bn || null, slug, b.description_en || null, b.description_bn || null, b.color || '#5D0096', parseInt(b.sort_order) || 0,
       b.is_active === false || b.is_active === 0 ? 0 : 1, b.meta_title || null, b.meta_description || null]
    );
    const [[row]] = await pool.query('SELECT *, 0 AS article_count FROM news_categories WHERE id=?', [r.insertId]);
    res.status(201).json(row);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Slug already exists' });
    res.status(500).json({ message: e.message });
  }
});

// PUT /categories/:id
router.put('/:id', auth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [[cur]] = await pool.query('SELECT * FROM news_categories WHERE id=?', [id]);
    if (!cur) return res.status(404).json({ message: 'Category not found' });
    const b = req.body || {};
    const name_en = b.name_en !== undefined ? String(b.name_en).trim() : cur.name_en;
    if (!name_en) return res.status(400).json({ message: 'English name required' });
    const [[dup]] = await pool.query('SELECT id FROM news_categories WHERE LOWER(name_en)=LOWER(?) AND id<>? LIMIT 1', [name_en, id]);
    if (dup) return res.status(409).json({ message: 'A category with this name already exists' });
    const slug = b.slug !== undefined && slugify(b.slug) ? await uniqueSlug(slugify(b.slug), id) : cur.slug;
    const pick = (k, d) => (b[k] !== undefined ? b[k] : d);
    await pool.query(
      `UPDATE news_categories SET name_en=?, name_bn=?, slug=?, description_en=?, description_bn=?, color=?, sort_order=?, is_active=?, meta_title=?, meta_description=? WHERE id=?`,
      [name_en, pick('name_bn', cur.name_bn) || null, slug, pick('description_en', cur.description_en) || null, pick('description_bn', cur.description_bn) || null,
       pick('color', cur.color) || '#5D0096', b.sort_order !== undefined ? (parseInt(b.sort_order) || 0) : cur.sort_order,
       b.is_active !== undefined ? (b.is_active ? 1 : 0) : cur.is_active, pick('meta_title', cur.meta_title) || null, pick('meta_description', cur.meta_description) || null, id]
    );
    const [[row]] = await pool.query('SELECT c.*, (SELECT COUNT(*) FROM news_articles a WHERE a.category_id=c.id) AS article_count FROM news_categories c WHERE c.id=?', [id]);
    res.json(row);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Slug already exists' });
    res.status(500).json({ message: e.message });
  }
});

// DELETE /categories/:id — refused while articles use it (existing behaviour)
router.delete('/:id', auth, async (req, res) => {
  try {
    const [[{ count }]] = await pool.query('SELECT COUNT(*) as count FROM news_articles WHERE category_id=?', [req.params.id]);
    if (count > 0) return res.status(409).json({ message: `Cannot delete — ${count} articles use this category. Deactivate it instead.` });
    const [r] = await pool.query('DELETE FROM news_categories WHERE id=?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ message: 'Category not found' });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = router;
