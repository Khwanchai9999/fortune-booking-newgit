// ===================================================
// routes/admin.js
// API สำหรับ Admin ดูภาพรวมทั้งระบบ + จัดการทุกร้านได้
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { uploadShopImage } = require('../middleware/upload');
const { SHOP_CATEGORIES } = require('../constants/shopCategories');

// ทุก route ในไฟล์นี้ต้องเป็น admin เท่านั้น
router.use(authMiddleware);
router.use(roleMiddleware('admin'));

// ===================================================
// GET /api/admin/stats - ดูสถิติภาพรวมระบบ
// ===================================================
router.get('/stats', async (req, res) => {
  try {
    const usersStats = await pool.query(`
      SELECT role, COUNT(*) as count
      FROM users
      GROUP BY role
    `);
    const shopsCount = await pool.query('SELECT COUNT(*) FROM shops WHERE is_active = true');
    const bookingsStats = await pool.query(`
      SELECT status, COUNT(*) as count
      FROM bookings
      GROUP BY status
    `);
    const revenue = await pool.query(`
      SELECT SUM(amount) as total
      FROM payments
      WHERE status = 'paid'
    `);

    res.json({
      users: usersStats.rows,
      total_shops: shopsCount.rows[0].count,
      bookings: bookingsStats.rows,
      total_revenue: revenue.rows[0].total || 0
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/admin/users - ดูผู้ใช้ทั้งหมด
// ===================================================
router.get('/users', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, email, name, role, phone, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ users: result.rows });
  } catch (err) {
    console.error('Admin get users error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PUT /api/admin/users/:id - แก้ไขข้อมูลผู้ใช้
// ===================================================
router.put('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, phone } = req.body;

    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ message: 'ไม่สามารถแก้ไขบัญชีตัวเองได้' });
    }

    const updates = [];
    const params = [];
    let paramCount = 1;

    if (name)  { updates.push(`name = $${paramCount++}`);  params.push(name); }
    if (email) { updates.push(`email = $${paramCount++}`); params.push(email); }
    if (role)  { updates.push(`role = $${paramCount++}`);  params.push(role); }
    if (phone !== undefined) { updates.push(`phone = $${paramCount++}`); params.push(phone); }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });
    }

    params.push(id);
    const result = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING id, email, name, role, phone`,
      params
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบผู้ใช้นี้' });
    }

    res.json({ message: 'แก้ไขข้อมูลสำเร็จ', user: result.rows[0] });
  } catch (err) {
    console.error('Admin update user error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// DELETE /api/admin/users/:id - ลบผู้ใช้
// ===================================================
router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ message: 'ไม่สามารถลบบัญชีตัวเองได้' });
    }

    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    res.json({ message: 'ลบผู้ใช้สำเร็จ' });
  } catch (err) {
    console.error('Admin delete user error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/admin/shops - ดูร้านทั้งหมด (รวมที่ปิดอยู่)
// ===================================================
router.get('/shops', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT s.*, u.name as owner_name, u.email as owner_email
      FROM shops s
      JOIN users u ON s.owner_id = u.id
      ORDER BY s.created_at DESC
    `);
    res.json({ shops: result.rows });
  } catch (err) {
    console.error('Admin get shops error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PUT /api/admin/shops/:id - แก้ไขข้อมูลร้าน (Admin)
// ===================================================
router.put('/shops/:id', uploadShopImage.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, price, bank_name, bank_account, bank_account_name,
            line_contact_url, line_id, contact_phone, contact_note } = req.body;
    const image_url = req.file ? req.file.path : undefined;

    if (category && !SHOP_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `ประเภทร้านไม่ถูกต้อง กรุณาเลือกจาก: ${SHOP_CATEGORIES.join(', ')}`
      });
    }

    if (line_contact_url && !line_contact_url.startsWith('https://')) {
      return res.status(400).json({ message: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' });
    }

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
    if (line_contact_url !== undefined) { updates.push(`line_contact_url = $${paramCount++}`); params.push(line_contact_url || null); }
    if (line_id !== undefined)     { updates.push(`line_id = $${paramCount++}`);     params.push(line_id || null); }
    if (contact_phone !== undefined){ updates.push(`contact_phone = $${paramCount++}`); params.push(contact_phone || null); }
    if (contact_note !== undefined) { updates.push(`contact_note = $${paramCount++}`);  params.push(contact_note || null); }
    if (image_url)   { updates.push(`image_url = $${paramCount++}`);   params.push(image_url); }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });
    }

    params.push(id);
    const result = await pool.query(
      `UPDATE shops SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    }

    res.json({ message: 'แก้ไขร้านสำเร็จ', shop: result.rows[0] });
  } catch (err) {
    console.error('Admin update shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PATCH /api/admin/shops/:id/toggle - เปิด/ปิดร้าน
// ===================================================
router.patch('/shops/:id/toggle', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(
      'UPDATE shops SET is_active = NOT is_active WHERE id = $1',
      [id]
    );
    res.json({ message: 'เปลี่ยนสถานะร้านสำเร็จ' });
  } catch (err) {
    console.error('Toggle shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// DELETE /api/admin/shops/:id - ลบร้าน
// ===================================================
router.delete('/shops/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM shops WHERE id = $1', [id]);
    res.json({ message: 'ลบร้านสำเร็จ' });
  } catch (err) {
    console.error('Admin delete shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/admin/bookings - ดูการจองทุกร้าน (Admin)
// ===================================================
router.get('/bookings', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT b.*,
             u.name as customer_name, u.phone as customer_phone,
             s.name as shop_name, s.id as shop_id,
             ts.date, ts.start_time, ts.end_time,
             p.id as payment_id, p.amount, p.status as payment_status, p.slip_url
      FROM bookings b
      JOIN users u ON b.customer_id = u.id
      JOIN shops s ON b.shop_id = s.id
      JOIN time_slots ts ON b.slot_id = ts.id
      LEFT JOIN payments p ON p.booking_id = b.id
      ORDER BY ts.date DESC, ts.start_time DESC
    `);
    res.json({ bookings: result.rows });
  } catch (err) {
    console.error('Admin get bookings error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/admin/payments - ดูการชำระเงินทุกร้าน (Admin)
// ===================================================
router.get('/payments', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.*,
             b.id as booking_id, b.customer_id, b.status as booking_status,
             s.name as shop_name, s.owner_id,
             u.name as customer_name,
             ts.date, ts.start_time
      FROM payments p
      JOIN bookings b ON p.booking_id = b.id
      JOIN shops s ON b.shop_id = s.id
      JOIN users u ON b.customer_id = u.id
      JOIN time_slots ts ON b.slot_id = ts.id
      ORDER BY p.created_at DESC
    `);
    res.json({ payments: result.rows });
  } catch (err) {
    console.error('Admin get payments error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/admin/slots/:shopId - ดู slot ว่างของร้านใดก็ได้ (Admin)
// ===================================================
router.get('/slots/:shopId', async (req, res) => {
  try {
    const { shopId } = req.params;
    const result = await pool.query(
      `SELECT * FROM time_slots
       WHERE shop_id = $1 AND is_booked = false AND date >= CURRENT_DATE
       ORDER BY date, start_time`,
      [shopId]
    );
    res.json({ slots: result.rows });
  } catch (err) {
    console.error('Admin get slots error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


module.exports = router;
