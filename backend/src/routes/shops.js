// ===================================================
// routes/shops.js
// API สำหรับร้านดูดวง
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { uploadShopImage } = require('../middleware/upload');
const { SHOP_CATEGORIES } = require('../constants/shopCategories');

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
    if (!result.rows[0])
      return res.status(404).json({ message: 'ไม่พบร้านนี้' });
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
    const {
      name, description, category, price,
      bank_name, bank_account, bank_account_name,
      line_contact_url, line_id, contact_phone, contact_note,
      owner_reminder_minutes,
    } = req.body;

    // ── Validate ข้อมูลหลัก ──
    if (!name)
      return res.status(400).json({ message: 'กรุณากรอกชื่อร้าน' });

    if (category && !SHOP_CATEGORIES.includes(category))
      return res.status(400).json({ message: `ประเภทร้านไม่ถูกต้อง กรุณาเลือกจาก: ${SHOP_CATEGORIES.join(', ')}` });

    // ── Validate ช่องทางติดต่อ (บังคับครบทุกช่อง) ──
    if (!line_contact_url || !line_contact_url.trim())
      return res.status(400).json({ message: 'กรุณากรอกลิงก์ LINE ร้าน' });

    if (!line_contact_url.startsWith('https://'))
      return res.status(400).json({ message: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' });

    if (!line_id || !line_id.trim())
      return res.status(400).json({ message: 'กรุณากรอก LINE ID ร้าน' });

    if (!contact_phone || !contact_phone.trim())
      return res.status(400).json({ message: 'กรุณากรอกเบอร์โทรร้าน' });

    if (!contact_note || !contact_note.trim())
      return res.status(400).json({ message: 'กรุณากรอกคำแนะนำการติดต่อ' });

    // ── Validate reminder ──
    const ownerReminderMins = owner_reminder_minutes ? parseInt(owner_reminder_minutes) : 30;
    if (isNaN(ownerReminderMins) || ownerReminderMins < 1 || ownerReminderMins > 1440)
      return res.status(400).json({ message: 'เวลาแจ้งเตือนร้านต้องอยู่ระหว่าง 1–1440 นาที' });

    const image_url = req.file ? req.file.path : null;

    const result = await pool.query(
      `INSERT INTO shops
        (owner_id, name, description, category, price, image_url,
         bank_name, bank_account, bank_account_name,
         line_contact_url, line_id, contact_phone, contact_note,
         owner_reminder_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [req.user.id, name, description, category, price, image_url,
       bank_name, bank_account, bank_account_name,
       line_contact_url, line_id, contact_phone, contact_note,
       ownerReminderMins]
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
    const {
      name, description, category, price,
      bank_name, bank_account, bank_account_name,
      line_contact_url, line_id, contact_phone, contact_note,
      owner_reminder_minutes,
    } = req.body;

    const check = await pool.query('SELECT owner_id FROM shops WHERE id = $1', [id]);
    if (!check.rows[0]) return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    if (check.rows[0].owner_id !== req.user.id) return res.status(403).json({ message: 'ไม่มีสิทธิ์แก้ไขร้านนี้' });

    if (category && !SHOP_CATEGORIES.includes(category))
      return res.status(400).json({ message: `ประเภทร้านไม่ถูกต้อง กรุณาเลือกจาก: ${SHOP_CATEGORIES.join(', ')}` });

    // ── Validate ช่องทางติดต่อ (บังคับครบทุกช่อง เมื่อแก้ไข) ──
    if (line_contact_url !== undefined) {
      if (!line_contact_url.trim())
        return res.status(400).json({ message: 'กรุณากรอกลิงก์ LINE ร้าน' });
      if (!line_contact_url.startsWith('https://'))
        return res.status(400).json({ message: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' });
    }

    if (line_id !== undefined && !line_id.trim())
      return res.status(400).json({ message: 'กรุณากรอก LINE ID ร้าน' });

    if (contact_phone !== undefined && !contact_phone.trim())
      return res.status(400).json({ message: 'กรุณากรอกเบอร์โทรร้าน' });

    if (contact_note !== undefined && !contact_note.trim())
      return res.status(400).json({ message: 'กรุณากรอกคำแนะนำการติดต่อ' });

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
    if (line_contact_url !== undefined) { updates.push(`line_contact_url = $${paramCount++}`); params.push(line_contact_url); }
    if (line_id !== undefined)     { updates.push(`line_id = $${paramCount++}`);     params.push(line_id); }
    if (contact_phone !== undefined){ updates.push(`contact_phone = $${paramCount++}`); params.push(contact_phone); }
    if (contact_note !== undefined) { updates.push(`contact_note = $${paramCount++}`);  params.push(contact_note); }
    if (owner_reminder_minutes !== undefined) {
      const ownerMins = parseInt(owner_reminder_minutes);
      if (!isNaN(ownerMins) && ownerMins >= 1 && ownerMins <= 1440) {
        updates.push(`owner_reminder_minutes = $${paramCount++}`);
        params.push(ownerMins);
      }
    }
    if (image_url) { updates.push(`image_url = $${paramCount++}`); params.push(image_url); }

    if (updates.length === 0)
      return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });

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