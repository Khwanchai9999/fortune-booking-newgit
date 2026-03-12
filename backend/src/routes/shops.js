// ===================================================
// routes/shops.js
// API สำหรับร้านดูดวง
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { uploadShopImage } = require('../middleware/upload');

// ===================================================
// GET /api/shops - ดูร้านทั้งหมด
// ===================================================
router.get('/', async (req, res) => {
  try {
    const { category } = req.query;

    let query = `
      SELECT s.*, u.name as owner_name
      FROM shops s
      JOIN users u ON s.owner_id = u.id
      WHERE s.is_active = true
    `;

    const params = [];

    if (category) {
      params.push(category);
      query += ` AND s.category = $${params.length}`;
    }

    query += ` ORDER BY s.created_at DESC`;

    const result = await pool.query(query, params);
    res.json({ shops: result.rows });

  } catch (err) {
    console.error('Get shops error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// GET /api/shops/my/shop - ดูร้านของ owner ตัวเอง
// ===================================================
router.get('/my/shop', authMiddleware, roleMiddleware('owner'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.*, u.name as owner_name
       FROM shops s
       JOIN users u ON s.owner_id = u.id
       WHERE s.owner_id = $1
       ORDER BY s.created_at DESC`,
      [req.user.id]
    );
    res.json({ shops: result.rows });
  } catch (err) {
    console.error('Get my shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// GET /api/shops/:id - ดูร้านเดียว
// ===================================================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT s.*, u.name as owner_name
       FROM shops s
       JOIN users u ON s.owner_id = u.id
       WHERE s.id = $1`,
      [id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    }

    res.json({ shop: result.rows[0] });

  } catch (err) {
    console.error('Get shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// POST /api/shops - สร้างร้านใหม่ (owner)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('owner'), uploadShopImage.single('image'), async (req, res) => {
  try {
    const { name, description, category, price, bank_name, bank_account, bank_account_name } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'กรุณากรอกชื่อร้าน' });
    }

    const image_url = req.file ? req.file.path : null;

    const result = await pool.query(
      `INSERT INTO shops (owner_id, name, description, category, price, image_url, bank_name, bank_account, bank_account_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.user.id, name, description, category, price, image_url, bank_name, bank_account, bank_account_name]
    );

    res.status(201).json({ message: 'สร้างร้านสำเร็จ', shop: result.rows[0] });

  } catch (err) {
    console.error('Create shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// PUT /api/shops/:id - แก้ไขร้าน (owner)
// ===================================================
router.put('/:id', authMiddleware, roleMiddleware('owner'), uploadShopImage.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, price, bank_name, bank_account, bank_account_name } = req.body;

    // ตรวจสิทธิ์ว่าเป็นร้านของตัวเองไหม
    const check = await pool.query('SELECT owner_id FROM shops WHERE id = $1', [id]);
    if (!check.rows[0]) return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    if (check.rows[0].owner_id !== req.user.id) return res.status(403).json({ message: 'ไม่มีสิทธิ์แก้ไขร้านนี้' });

    const image_url = req.file ? req.file.path : undefined;

    const updates = [];
    const params = [];
    let paramCount = 1;

    if (name)        { updates.push(`name = $${paramCount++}`);        params.push(name); }
    if (description !== undefined) { updates.push(`description = $${paramCount++}`); params.push(description); }
    if (category)    { updates.push(`category = $${paramCount++}`);    params.push(category); }
    if (price !== undefined)       { updates.push(`price = $${paramCount++}`);       params.push(price); }
    if (bank_name !== undefined)   { updates.push(`bank_name = $${paramCount++}`);   params.push(bank_name); }
    if (bank_account !== undefined){ updates.push(`bank_account = $${paramCount++}`);params.push(bank_account); }
    if (bank_account_name !== undefined) { updates.push(`bank_account_name = $${paramCount++}`); params.push(bank_account_name); }
    if (image_url)   { updates.push(`image_url = $${paramCount++}`);   params.push(image_url); }

    if (updates.length === 0) return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });

    params.push(id);
    const result = await pool.query(
      `UPDATE shops SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    res.json({ message: 'แก้ไขร้านสำเร็จ', shop: result.rows[0] });

  } catch (err) {
    console.error('Update shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;