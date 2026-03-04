// ===================================================
// routes/shops.js
// จัดการ API เกี่ยวกับร้านดูดวง
// - ลูกค้า: ดูรายการร้านทั้งหมดได้
// - เจ้าของร้าน: จัดการร้านตัวเองได้
// - Admin: จัดการร้านทุกร้านได้
//
// OWASP A01: เช็ค owner_id ก่อนแก้ไขข้อมูลร้าน
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const multer = require('multer');
const path = require('path');

// ===================================================
// ตั้งค่า multer สำหรับอัปโหลดรูปร้าน
// ===================================================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/shops/');
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + file.originalname;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('อนุญาตเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp)'), false);
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });


// ===================================================
// GET /api/shops - ดูร้านทั้งหมด (ทุกคนดูได้)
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

    query += ' ORDER BY s.created_at DESC';

    const result = await pool.query(query, params);
    res.json({ shops: result.rows });

  } catch (err) {
    console.error('Get shops error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/shops/my/shop - ดูร้านของตัวเอง (เฉพาะ owner)
// *** ต้องอยู่ก่อน /:id ไม่งั้น express จะตีความ "my" เป็น id ***
// ===================================================
router.get('/my/shop', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM shops WHERE owner_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ shops: result.rows });
  } catch (err) {
    console.error('Get my shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/shops/:id - ดูข้อมูลร้านเดียว
// ===================================================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT s.*, u.name as owner_name, u.phone as owner_phone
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
// POST /api/shops - สร้างร้านใหม่ (เฉพาะ owner)
// ===================================================
router.post('/',
  authMiddleware,
  roleMiddleware('owner', 'admin'),
  upload.single('image'),
  async (req, res) => {
    try {
      const { name, description, category, price, bank_name, bank_account, bank_account_name } = req.body;
      const owner_id = req.user.id;

      if (!name) {
        return res.status(400).json({ message: 'กรุณาใส่ชื่อร้าน' });
      }

      const image_url = req.file ? `/uploads/shops/${req.file.filename}` : null;

      const result = await pool.query(
        `INSERT INTO shops (owner_id, name, description, category, price, image_url, bank_name, bank_account, bank_account_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [owner_id, name, description, category, price || 0, image_url, bank_name || null, bank_account || null, bank_account_name || null]
      );

      res.status(201).json({ message: 'สร้างร้านสำเร็จ', shop: result.rows[0] });
    } catch (err) {
      console.error('Create shop error:', err);
      res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
    }
  }
);


// ===================================================
// PUT /api/shops/:id - แก้ไขร้าน (เฉพาะเจ้าของร้านนั้น)
// ===================================================
router.put('/:id',
  authMiddleware,
  roleMiddleware('owner', 'admin'),
  upload.single('image'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { name, description, category, price, is_active, bank_name, bank_account, bank_account_name } = req.body;

      // OWASP A01: ตรวจว่าเป็นเจ้าของร้านนี้จริงๆ
      const shopResult = await pool.query(
        'SELECT owner_id FROM shops WHERE id = $1',
        [id]
      );

      if (!shopResult.rows[0]) {
        return res.status(404).json({ message: 'ไม่พบร้านนี้' });
      }

      if (shopResult.rows[0].owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์แก้ไขร้านนี้' });
      }

      const image_url = req.file ? `/uploads/shops/${req.file.filename}` : undefined;

      const updates = [];
      const params = [];
      let paramCount = 1;

      if (name) { updates.push(`name = $${paramCount++}`); params.push(name); }
      if (description !== undefined) { updates.push(`description = $${paramCount++}`); params.push(description); }
      if (category) { updates.push(`category = $${paramCount++}`); params.push(category); }
      if (price !== undefined) { updates.push(`price = $${paramCount++}`); params.push(price); }
      if (is_active !== undefined) { updates.push(`is_active = $${paramCount++}`); params.push(is_active); }
      if (image_url) { updates.push(`image_url = $${paramCount++}`); params.push(image_url); }
      if (bank_name !== undefined) { updates.push(`bank_name = $${paramCount++}`); params.push(bank_name); }
      if (bank_account !== undefined) { updates.push(`bank_account = $${paramCount++}`); params.push(bank_account); }
      if (bank_account_name !== undefined) { updates.push(`bank_account_name = $${paramCount++}`); params.push(bank_account_name); }

      if (updates.length === 0) {
        return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });
      }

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
  }
);

module.exports = router;