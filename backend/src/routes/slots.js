// ===================================================
// routes/slots.js
// จัดการ API เกี่ยวกับช่วงเวลาการจอง (Time Slots)
// - เจ้าของร้านสร้าง/ลบเวลาได้
// - ลูกค้าดูเวลาที่ว่างได้
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');


// ===================================================
// GET /api/slots/:shopId - ดูเวลาที่ว่างของร้าน
// รับ query param: ?date=2024-12-25
// ===================================================
router.get('/:shopId', async (req, res) => {
  try {
    const { shopId } = req.params;
    const { date } = req.query; // รับวันที่ที่ต้องการดู

    let query = `
      SELECT * FROM time_slots
      WHERE shop_id = $1
        AND is_booked = false
        AND date >= CURRENT_DATE
    `; // ดูเฉพาะเวลาที่ยังไม่ถูกจองและยังไม่ผ่านมา

    const params = [shopId];

    // ถ้าระบุวันที่ ให้กรองเฉพาะวันนั้น
    if (date) {
      params.push(date);
      query += ` AND date = $${params.length}`;
    }

    query += ' ORDER BY date, start_time';

    const result = await pool.query(query, params);
    res.json({ slots: result.rows });

  } catch (err) {
    console.error('Get slots error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// POST /api/slots - สร้างช่วงเวลาใหม่ (เฉพาะ owner)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const { shop_id, date, start_time, end_time } = req.body;

    if (!shop_id || !date || !start_time || !end_time) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
    }

    // OWASP A01: ตรวจว่าเป็นเจ้าของร้านนี้จริงๆ
    const shopCheck = await pool.query(
      'SELECT owner_id FROM shops WHERE id = $1',
      [shop_id]
    );

    if (!shopCheck.rows[0] || shopCheck.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการร้านนี้' });
    }

    // สร้าง time slot (UNIQUE constraint จะป้องกันเวลาซ้ำ)
    const result = await pool.query(
      `INSERT INTO time_slots (shop_id, date, start_time, end_time)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [shop_id, date, start_time, end_time]
    );

    res.status(201).json({ message: 'สร้างช่วงเวลาสำเร็จ', slot: result.rows[0] });

  } catch (err) {
    // ถ้า error เกิดจากเวลาซ้ำ
    if (err.code === '23505') {
      return res.status(409).json({ message: 'ช่วงเวลานี้มีอยู่แล้ว' });
    }
    console.error('Create slot error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// POST /api/slots/bulk - สร้างหลายช่วงเวลาพร้อมกัน
// ===================================================
router.post('/bulk', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    // slots = array ของ {shop_id, date, start_time, end_time}
    const { slots } = req.body;

    if (!Array.isArray(slots) || slots.length === 0) {
      return res.status(400).json({ message: 'กรุณาส่งข้อมูลเวลา' });
    }

    // ใช้ Transaction เพื่อให้ทุก slot สร้างพร้อมกัน หรือไม่สร้างเลย
    const client = await pool.connect();
    try {
      await client.query('BEGIN'); // เริ่ม transaction

      const created = [];
      for (const slot of slots) {
        const result = await client.query(
          `INSERT INTO time_slots (shop_id, date, start_time, end_time)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT DO NOTHING
           RETURNING *`,
          [slot.shop_id, slot.date, slot.start_time, slot.end_time]
        );
        if (result.rows[0]) created.push(result.rows[0]);
      }

      await client.query('COMMIT'); // ยืนยัน transaction
      res.status(201).json({ message: `สร้างสำเร็จ ${created.length} ช่วงเวลา`, slots: created });

    } catch (err) {
      await client.query('ROLLBACK'); // ถ้า error ให้ยกเลิกทุกอย่าง
      throw err;
    } finally {
      client.release(); // คืน connection กลับ pool
    }

  } catch (err) {
    console.error('Bulk create slots error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// DELETE /api/slots/:id - ลบช่วงเวลา (เฉพาะ owner)
// ===================================================
router.delete('/:id', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const { id } = req.params;

    // ตรวจว่าเวลานี้ถูกจองแล้วหรือยัง
    const slot = await pool.query(
      `SELECT ts.*, s.owner_id FROM time_slots ts
       JOIN shops s ON ts.shop_id = s.id
       WHERE ts.id = $1`,
      [id]
    );

    if (!slot.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบช่วงเวลานี้' });
    }

    // ป้องกันการลบเวลาที่ถูกจองแล้ว
    if (slot.rows[0].is_booked) {
      return res.status(400).json({ message: 'ไม่สามารถลบช่วงเวลาที่มีการจองแล้ว' });
    }

    // OWASP A01: ตรวจว่าเป็นเจ้าของร้าน
    if (slot.rows[0].owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ลบช่วงเวลานี้' });
    }

    await pool.query('DELETE FROM time_slots WHERE id = $1', [id]);
    res.json({ message: 'ลบช่วงเวลาสำเร็จ' });

  } catch (err) {
    console.error('Delete slot error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;
