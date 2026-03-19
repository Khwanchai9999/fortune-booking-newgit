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
    const { date } = req.query;

    let query = `
      SELECT * FROM time_slots
      WHERE shop_id = $1
        AND is_booked = false
        AND (
          date > CURRENT_DATE
          OR (date = CURRENT_DATE AND start_time > (NOW() AT TIME ZONE 'Asia/Bangkok')::time)
        )
    `;

    const params = [shopId];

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
// เพิ่ม reminder_minutes: แจ้งเตือนก่อนกี่นาที
// ===================================================
router.post('/', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const { shop_id, date, start_time, end_time, reminder_minutes } = req.body;

    if (!shop_id || !date || !start_time || !end_time) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
    }

    // ตรวจสอบว่าวันที่และเวลาไม่ผ่านไปแล้ว (เทียบกับเวลาไทย)
    const nowBKK = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
    const todayStr = nowBKK.toISOString().split('T')[0];
    const slotDateTime = new Date(`${date}T${start_time}:00+07:00`);
    if (slotDateTime <= nowBKK) {
      return res.status(400).json({ message: 'ไม่สามารถเพิ่มช่วงเวลาที่ผ่านไปแล้วได้' });
    }

    // OWASP A01: ตรวจว่าเป็นเจ้าของร้านนี้จริงๆ
    if (req.user.role === 'owner') {
      const shopCheck = await pool.query(
        'SELECT owner_id FROM shops WHERE id = $1',
        [shop_id]
      );

      if (!shopCheck.rows[0] || shopCheck.rows[0].owner_id !== req.user.id) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการร้านนี้' });
      }
    }

    // reminder_minutes: ถ้าไม่ระบุ default = 60 นาที (1 ชั่วโมง)
    const reminderMins = reminder_minutes ? parseInt(reminder_minutes) : 60;

    const result = await pool.query(
      `INSERT INTO time_slots (shop_id, date, start_time, end_time, reminder_minutes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [shop_id, date, start_time, end_time, reminderMins]
    );

    res.status(201).json({ message: 'สร้างช่วงเวลาสำเร็จ', slot: result.rows[0] });

  } catch (err) {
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
    const { slots } = req.body;

    if (!Array.isArray(slots) || slots.length === 0) {
      return res.status(400).json({ message: 'กรุณาส่งข้อมูลเวลา' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const created = [];
      for (const slot of slots) {
        const reminderMins = slot.reminder_minutes ? parseInt(slot.reminder_minutes) : 60;
        const result = await client.query(
          `INSERT INTO time_slots (shop_id, date, start_time, end_time, reminder_minutes)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT DO NOTHING
           RETURNING *`,
          [slot.shop_id, slot.date, slot.start_time, slot.end_time, reminderMins]
        );
        if (result.rows[0]) created.push(result.rows[0]);
      }

      await client.query('COMMIT');
      res.status(201).json({ message: `สร้างสำเร็จ ${created.length} ช่วงเวลา`, slots: created });

    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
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

    const slot = await pool.query(
      `SELECT ts.*, s.owner_id FROM time_slots ts
       JOIN shops s ON ts.shop_id = s.id
       WHERE ts.id = $1`,
      [id]
    );

    if (!slot.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบช่วงเวลานี้' });
    }

    if (slot.rows[0].is_booked) {
      return res.status(400).json({ message: 'ไม่สามารถลบช่วงเวลาที่มีการจองแล้ว' });
    }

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