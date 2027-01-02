const express = require('express');
const router = express.Router();
const { parseBdDateTime, sellingPrice } = require('../lib/flashDeals');
const pool = require('../db');
const authMiddleware = require('../middleware/auth');

function computeStatus(row) {
  if (!row.is_active) return 'inactive';
  const now = new Date();
  const start = new Date(row.start_date);
  const end = new Date(row.end_date);
  if (now < start) return 'scheduled';
  if (now > end) return 'expired';
  return 'active';
}

function fmt(r) {
  return {
    id: r.id,
    title: r.title,
    description: r.description || '',
    discountType: r.discount_type,
    discountValue: Number(r.discount_value),
    startDate: r.start_date,
    endDate: r.end_date,
    minPurchaseAmount: Number(r.min_purchase_amount || 0),
    badge: r.badge || '',
    isActive: !!r.is_active,
    status: computeStatus(r),
    productCount: Number(r.product_count || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const badDiscount = (type, value) => !Number.isFinite(Number(value)) || Number(value) < 0 || (type === 'percentage' && Number(value) > 100);

/** Returns an error message, or null. A flash price of 0 means "use the campaign discount". */
async function productProblem(db, list, discountValue) {
  const ids = list.map(p => Number(p.productId));
  if (ids.some(id => !Number.isInteger(id) || id <= 0)) return 'One or more product IDs are invalid';
  if (new Set(ids).size !== ids.length) return 'A product can only be added once';
  if (!ids.length) return null;
  const [rows] = await db.query('SELECT id, name, regular_price, sale_price FROM products WHERE id IN (?) AND deleted_at IS NULL', [ids]);
  if (rows.length !== ids.length) return 'One or more product IDs are invalid';
  const byId = new Map(rows.map(r => [r.id, r]));
  for (const item of list) {
    const product = byId.get(Number(item.productId));
    const price = Number(item.flashSalePrice || 0);
    if (!Number.isFinite(price) || price < 0) return `Invalid flash sale price for "${product.name}"`;
    if (price === 0 && !(Number(discountValue) > 0)) return `Enter a flash sale price for "${product.name}"`;
    if (price > 0 && price >= sellingPrice(product)) return `Flash sale price for "${product.name}" must be below its current price of ৳${sellingPrice(product)}`;
    for (const key of ['flashSaleQuantity', 'perCustomerLimit']) {
      const n = Number(item[key] ?? 0);
      if (!Number.isInteger(n) || n < 0) return `Quantity and per-customer limit for "${product.name}" must be whole numbers`;
    }
  }
  return null;
}

// GET /api/flash-sales — list with search/filter/pagination
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { search = '', status = '', page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const where = [];
    const params = [];

    if (search) {
      where.push('fs.title LIKE ?');
      params.push(`%${search}%`);
    }
    if (status === 'inactive') {
      where.push('fs.is_active = 0');
    } else if (status === 'active') {
      where.push('fs.is_active = 1 AND fs.start_date <= UTC_TIMESTAMP() AND fs.end_date > UTC_TIMESTAMP()');
    } else if (status === 'scheduled') {
      where.push('fs.is_active = 1 AND fs.start_date > UTC_TIMESTAMP()');
    } else if (status === 'expired') {
      where.push('fs.is_active = 1 AND fs.end_date <= UTC_TIMESTAMP()');
    }

    const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const [rows] = await pool.query(
      `SELECT fs.*,
         (SELECT COUNT(*) FROM flash_sale_products fsp WHERE fsp.flash_sale_id = fs.id) AS product_count
       FROM flash_sales fs
       ${whereStr}
       ORDER BY fs.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM flash_sales fs ${whereStr}`,
      params
    );

    const items = rows.map(fmt);

    res.json({ items, total: Number(total), page: Number(page), limit: Number(limit) });
  } catch (err) {
    console.error('GET /flash-sales:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/flash-sales/products — available products with full filters
router.get('/products', authMiddleware, async (req, res) => {
  try {
    const {
      name = '', sku = '',
      mainCategoryId = '', subcategoryId = '', thirdCategoryId = '', fourthCategoryId = '',
      brandId = '', status = '',
      priceMin = '', priceMax = '',
      stockAvailability = '',
      page = 1, limit = 24,
    } = req.query;

    const offset = (Number(page) - 1) * Number(limit);
    const where = ['p.deleted_at IS NULL'];
    const params = [];

    if (status) {
      where.push('p.status = ?');
      params.push(status);
    } else {
      where.push("p.status IN ('active','published')");
    }

    if (name) {
      where.push('(p.name LIKE ? OR p.name_bn LIKE ?)');
      params.push(`%${name}%`, `%${name}%`);
    }

    if (sku) {
      where.push('p.sku LIKE ?');
      params.push(`%${sku}%`);
    }

    // Category filter: most-specific wins, walk descendants via CTE
    const catId = fourthCategoryId || thirdCategoryId || subcategoryId || mainCategoryId;
    if (catId) {
      if (fourthCategoryId) {
        where.push('p.category_id = ?');
        params.push(Number(catId));
      } else {
        where.push(`p.category_id IN (
          WITH RECURSIVE subtree AS (
            SELECT id FROM categories WHERE id = ?
            UNION ALL SELECT c.id FROM categories c INNER JOIN subtree s ON c.parent_id = s.id
          ) SELECT id FROM subtree
        )`);
        params.push(Number(catId));
      }
    }

    if (brandId) {
      where.push('p.brand_id = ?');
      params.push(Number(brandId));
    }

    if (priceMin !== '') {
      where.push('p.regular_price >= ?');
      params.push(Number(priceMin));
    }

    if (priceMax !== '') {
      where.push('p.regular_price <= ?');
      params.push(Number(priceMax));
    }

    if (stockAvailability === 'in_stock') {
      where.push('p.stock > 0');
    } else if (stockAvailability === 'low_stock') {
      where.push('p.stock > 0 AND p.stock <= COALESCE(p.low_stock_threshold, 5)');
    } else if (stockAvailability === 'out_of_stock') {
      where.push('p.stock <= 0');
    }

    const whereStr = 'WHERE ' + where.join(' AND ');

    // Load category map for ancestor resolution
    const [allCats] = await pool.query('SELECT id, name, parent_id, level FROM categories WHERE deleted_at IS NULL');
    const catMap = {};
    allCats.forEach(c => { catMap[String(c.id)] = c; });

    function getAncestors(cid) {
      const result = [];
      let cur = catMap[String(cid)];
      let safety = 8;
      while (cur && safety-- > 0) {
        result.unshift({ id: cur.id, name: cur.name, level: Number(cur.level) });
        cur = cur.parent_id ? catMap[String(cur.parent_id)] : null;
      }
      return result;
    }

    const [rows] = await pool.query(
      `SELECT p.id, p.name, p.name_bn, p.sku, p.regular_price, p.sale_price,
              p.stock, p.thumbnail, p.status, p.low_stock_threshold, p.brand_id, p.category_id,
              c.name AS cat_name, b.name AS brand_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       ${whereStr}
       ORDER BY p.name ASC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM products p ${whereStr}`,
      params
    );

    const items = rows.map(r => {
      const ancestors = r.category_id ? getAncestors(r.category_id) : [];
      return {
        id: r.id,
        name: r.name,
        sku: r.sku,
        regularPrice: Number(r.regular_price),
        salePrice: r.sale_price != null ? Number(r.sale_price) : null,
        stock: Number(r.stock),
        lowStockThreshold: Number(r.low_stock_threshold || 5),
        thumbnail: r.thumbnail || null,
        status: r.status,
        brandName: r.brand_name || '',
        categoryId: r.category_id,
        categoryName: r.cat_name || '',
        mainCategoryName: ancestors[0]?.name || r.cat_name || '',
        subCategoryName: ancestors.length >= 2 ? ancestors[1].name : '',
      };
    });

    res.json({ items, total: Number(total) });
  } catch (err) {
    console.error('GET /flash-sales/products:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/flash-sales/meta — categories and brands for filter dropdowns
router.get('/meta', authMiddleware, async (req, res) => {
  try {
    const [categories] = await pool.query(
      `SELECT id, name, parent_id, level
       FROM categories WHERE is_active = 1 AND deleted_at IS NULL
       ORDER BY level ASC, sort_order ASC, name ASC`
    );
    const [brands] = await pool.query(
      `SELECT id, name FROM brands WHERE is_active = 1 ORDER BY name ASC`
    );
    const mainCategoryCount = categories.filter(c => Number(c.level) === 1).length;
    res.json({ categories, brands, mainCategoryCount });
  } catch (err) {
    console.error('GET /flash-sales/meta:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/flash-sales/:id — single record with its products
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const [[row]] = await pool.query(
      `SELECT fs.*,
         (SELECT COUNT(*) FROM flash_sale_products fsp WHERE fsp.flash_sale_id = fs.id) AS product_count
       FROM flash_sales fs WHERE fs.id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ message: 'Not found' });

    const [products] = await pool.query(
      `SELECT p.id, p.name, p.sku, p.regular_price, p.sale_price, p.stock, p.thumbnail,
              fsp.flash_sale_price, fsp.flash_sale_quantity, fsp.per_customer_limit
       FROM flash_sale_products fsp
       JOIN products p ON p.id = fsp.product_id
       WHERE fsp.flash_sale_id = ?`,
      [req.params.id]
    );

    res.json({
      ...fmt(row),
      products: products.map(p => ({
        id: p.id, name: p.name, sku: p.sku,
        regularPrice: Number(p.regular_price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        stock: p.stock, thumbnail: p.thumbnail || null,
        flashSalePrice: Number(p.flash_sale_price),
        flashSaleQuantity: Number(p.flash_sale_quantity),
        perCustomerLimit: Number(p.per_customer_limit),
      })),
    });
  } catch (err) {
    console.error('GET /flash-sales/:id:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/flash-sales — create
router.post('/', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      title, description = '', discountType = 'fixed', discountValue = 0,
      startDate, endDate, minPurchaseAmount = 0, badge = '',
      isActive = true, productIds = [], products: productConfigs = [],
    } = req.body;
    // Support both productIds[] (legacy) and products[{productId,flashSalePrice,...}]
    const resolvedProducts = productConfigs.length > 0
      ? productConfigs
      : productIds.map(id => ({ productId: id, flashSalePrice: 0, flashSaleQuantity: 0, perCustomerLimit: 1 }));

    if (!title?.trim()) return res.status(400).json({ message: 'Title is required' });
    if (!['percentage', 'fixed'].includes(discountType))
      return res.status(400).json({ message: 'discount_type must be percentage or fixed' });
    if (discountValue == null || badDiscount(discountType, discountValue))
      return res.status(400).json({ message: 'Discount must be 0 or more (a percentage cannot exceed 100)' });
    if (!startDate || !endDate)
      return res.status(400).json({ message: 'startDate and endDate are required' });
    const start = parseBdDateTime(startDate);
    const end = parseBdDateTime(endDate);
    if (!start || !end)
      return res.status(400).json({ message: 'Invalid startDate or endDate' });
    if (start >= end)
      return res.status(400).json({ message: 'endDate must be after startDate' });

    if (end <= new Date())
      return res.status(400).json({ message: 'End date/time is already in the past' });
    const problem = await productProblem(conn, resolvedProducts, discountValue);
    if (problem) return res.status(400).json({ message: problem });

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO flash_sales (title, description, discount_type, discount_value, start_date, end_date, min_purchase_amount, badge, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title.trim(), description, discountType, Number(discountValue),
       start, end, Number(minPurchaseAmount), badge, isActive ? 1 : 0]
    );

    const saleId = result.insertId;

    if (resolvedProducts.length > 0) {
      await conn.query(
        'INSERT IGNORE INTO flash_sale_products (flash_sale_id, product_id, flash_sale_price, flash_sale_quantity, per_customer_limit) VALUES ?',
        [resolvedProducts.map(p => [saleId, p.productId, Number(p.flashSalePrice)||0, Number(p.flashSaleQuantity)||0, Number(p.perCustomerLimit)||1])]
      );
    }

    await conn.commit();

    const [[row]] = await conn.query(
      `SELECT fs.*, (SELECT COUNT(*) FROM flash_sale_products fsp WHERE fsp.flash_sale_id = fs.id) AS product_count
       FROM flash_sales fs WHERE fs.id = ?`,
      [saleId]
    );

    res.status(201).json(fmt(row));
  } catch (err) {
    await conn.rollback();
    console.error('POST /flash-sales:', err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

// PUT /api/flash-sales/:id — full update
router.put('/:id', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const [[existing]] = await conn.query('SELECT * FROM flash_sales WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ message: 'Not found' });

    const {
      title, description, discountType, discountValue,
      startDate, endDate, minPurchaseAmount, badge, isActive,
      productIds, products: productConfigs,
    } = req.body;

    if (title !== undefined && !String(title).trim())
      return res.status(400).json({ message: 'Title cannot be empty' });
    if (discountType !== undefined && !['percentage', 'fixed'].includes(discountType))
      return res.status(400).json({ message: 'Invalid discountType' });

    const start = startDate != null ? parseBdDateTime(startDate) : null;
    const end = endDate != null ? parseBdDateTime(endDate) : null;
    if ((startDate != null && !start) || (endDate != null && !end))
      return res.status(400).json({ message: 'Invalid startDate or endDate' });
    if ((start ?? existing.start_date) >= (end ?? existing.end_date))
      return res.status(400).json({ message: 'endDate must be after startDate' });

    // Support both productIds[] and products[{productId,...}]
    const resolvedPutProducts = Array.isArray(productConfigs)
      ? productConfigs
      : productIds !== undefined
        ? productIds.map(id => ({ productId: id, flashSalePrice: 0, flashSaleQuantity: 0, perCustomerLimit: 1 }))
        : undefined;

    if (discountValue != null && badDiscount(discountType ?? existing.discount_type, discountValue))
      return res.status(400).json({ message: 'Discount must be 0 or more (a percentage cannot exceed 100)' });
    if (resolvedPutProducts !== undefined) {
      const problem = await productProblem(conn, resolvedPutProducts, discountValue ?? existing.discount_value);
      if (problem) return res.status(400).json({ message: problem });
    }

    await conn.beginTransaction();

    await conn.query(
      `UPDATE flash_sales SET
         title             = COALESCE(?, title),
         description       = COALESCE(?, description),
         discount_type     = COALESCE(?, discount_type),
         discount_value    = COALESCE(?, discount_value),
         start_date        = COALESCE(?, start_date),
         end_date          = COALESCE(?, end_date),
         min_purchase_amount = COALESCE(?, min_purchase_amount),
         badge             = COALESCE(?, badge),
         is_active         = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        title != null ? String(title).trim() : null,
        description ?? null,
        discountType ?? null,
        discountValue != null ? Number(discountValue) : null,
        start, end,
        minPurchaseAmount != null ? Number(minPurchaseAmount) : null,
        badge ?? null,
        isActive != null ? (isActive ? 1 : 0) : null,
        req.params.id,
      ]
    );

    if (resolvedPutProducts !== undefined) {
      await conn.query('DELETE FROM flash_sale_products WHERE flash_sale_id = ?', [req.params.id]);
      if (resolvedPutProducts.length > 0) {
        await conn.query(
          'INSERT IGNORE INTO flash_sale_products (flash_sale_id, product_id, flash_sale_price, flash_sale_quantity, per_customer_limit) VALUES ?',
          [resolvedPutProducts.map(p => [Number(req.params.id), p.productId, Number(p.flashSalePrice)||0, Number(p.flashSaleQuantity)||0, Number(p.perCustomerLimit)||1])]
        );
      }
    }

    await conn.commit();

    const [[row]] = await conn.query(
      `SELECT fs.*, (SELECT COUNT(*) FROM flash_sale_products fsp WHERE fsp.flash_sale_id = fs.id) AS product_count
       FROM flash_sales fs WHERE fs.id = ?`,
      [req.params.id]
    );

    res.json(fmt(row));
  } catch (err) {
    await conn.rollback();
    console.error('PUT /flash-sales/:id:', err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

// PATCH /api/flash-sales/:id/status — toggle active/inactive
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { isActive } = req.body;
    if (isActive == null) return res.status(400).json({ message: 'isActive is required' });

    const [[row]] = await pool.query('SELECT id FROM flash_sales WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ message: 'Not found' });

    await pool.query('UPDATE flash_sales SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, req.params.id]);

    const [[updated]] = await pool.query(
      `SELECT fs.*, (SELECT COUNT(*) FROM flash_sale_products fsp WHERE fsp.flash_sale_id = fs.id) AS product_count
       FROM flash_sales fs WHERE fs.id = ?`,
      [req.params.id]
    );

    res.json(fmt(updated));
  } catch (err) {
    console.error('PATCH /flash-sales/:id/status:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/flash-sales/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const [[row]] = await conn.query('SELECT * FROM flash_sales WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ message: 'Not found' });

    if (computeStatus(row) === 'active') {
      return res.status(400).json({ message: 'Cannot delete an active flash sale. Deactivate it first.' });
    }

    await conn.beginTransaction();
    await conn.query('DELETE FROM flash_sale_products WHERE flash_sale_id = ?', [req.params.id]);
    await conn.query('DELETE FROM flash_sale_categories WHERE flash_sale_id = ?', [req.params.id]);
    await conn.query('DELETE FROM flash_sales WHERE id = ?', [req.params.id]);
    await conn.commit();

    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    await conn.rollback();
    console.error('DELETE /flash-sales/:id:', err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

module.exports = router;
