// ===================================================
// routes/slots.js
// ===================================================

const router = require('../utils/asyncRouter')();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { isId, isDate, isTime, isPastBangkok, sqlFutureSlot, sqlSlotWindow, sendError } = require('../utils/validate');

for (const name of ['id', 'shopId']) {
  router.param(name, (req, res, next, value) =>
    isId(value) ? next() : res.status(404).json({ message: 'ไม่พบข้อมูล' }));
}

// ตรวจข้อมูลช่วงเวลา 1 รายการ คืนข้อความ error ถ้าไม่ผ่าน
function checkSlotInput({ shop_id, date, start_time, end_time, reminder_minutes }) {
  if (!shop_id || !date || !start_time || !end_time) return 'กรุณากรอกข้อมูลให้ครบ';
  if (!isId(shop_id) || !isDate(date) || !isTime(start_time) || !isTime(end_time)) return 'รูปแบบวันหรือเวลาไม่ถูกต้อง';
  if (reminder_minutes && !(Number(reminder_minutes) >= 1 && Number(reminder_minutes) <= 1440)) {
    return 'เวลาแจ้งเตือนต้องอยู่ระหว่าง 1–1440 นาที';
  }
  // วันเวลาที่กรอกเป็นเวลาประเทศไทย
  if (isPastBangkok(date, start_time)) return 'ไม่สามารถเพิ่มช่วงเวลาที่ผ่านไปแล้วได้';
  return null;
}

// ตรวจสอบว่าเป็นเจ้าของร้านก่อนแก้ข้อมูล (admin จัดการได้ทุกร้าน)
async function canManageShop(user, shopId) {
  const shop = await pool.query('SELECT owner_id FROM shops WHERE id = $1 AND deleted_at IS NULL', [shopId]);
  return !!shop.rows[0] && (user.role === 'admin' || shop.rows[0].owner_id === user.id);
}

// ถ้าเคยลบช่วงเวลาเดียวกันไว้ ให้เปิดใช้แถวเดิมอีกครั้ง
async function insertSlot(db, { shop_id, date, start_time, end_time, reminder_minutes }) {
  const result = await db.query(
    `INSERT INTO time_slots (shop_id, date, start_time, end_time, reminder_minutes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (shop_id, date, start_time) DO UPDATE
       SET deleted_at = NULL, end_time = EXCLUDED.end_time,
           reminder_minutes = EXCLUDED.reminder_minutes, is_booked = false
       WHERE time_slots.deleted_at IS NOT NULL
     RETURNING *`,
    [shop_id, date, start_time, end_time, reminder_minutes ? parseInt(reminder_minutes) : 60]
  );
  return result.rows[0];
}


// ===================================================
// GET /api/slots/:shopId - ดูเวลาที่ว่างของร้าน
// ===================================================
router.get('/:shopId', async (req, res) => {
  try {
    const { shopId } = req.params;
    const { date, from } = req.query;

    if ((date && !isDate(date)) || (from && !isDate(from))) return res.status(400).json({ message: 'รูปแบบวันที่ไม่ถูกต้อง' });

    // เทียบวันและเวลาด้วยเวลาไทยพร้อมกัน (CURRENT_DATE เป็น UTC จะเพี้ยนช่วง 00:00-07:00)
    let query = `
      SELECT ts.* FROM time_slots ts
      JOIN shops s ON s.id = ts.shop_id
      WHERE ts.shop_id = $1
        AND ts.is_booked = false
        AND ts.deleted_at IS NULL
        AND s.is_active = true AND s.deleted_at IS NULL
        AND ${sqlFutureSlot('ts')}
    `;

    const params = [shopId];

    if (date) {
      params.push(date);
      query += ` AND date = $${params.length}`;
    } else {
      params.push(from || null);
      query += ` AND ${sqlSlotWindow('ts', `$${params.length}`)}`;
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
// GET /api/slots/:shopId/all - ดูทุกช่วงเวลารวมที่ถูกจอง (เจ้าของร้าน/admin)
// ===================================================
router.get('/:shopId/all', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    if (!await canManageShop(req.user, req.params.shopId)) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ดูข้อมูลร้านนี้' });
    }
    const result = await pool.query(
      'SELECT * FROM time_slots WHERE shop_id = $1 AND deleted_at IS NULL ORDER BY date, start_time',
      [req.params.shopId]
    );
    res.json({ slots: result.rows });
  } catch (err) {
    sendError(res, err, 'Get all slots error:');
  }
});


// ===================================================
// POST /api/slots - สร้างช่วงเวลาใหม่ (เฉพาะ owner)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const problem = checkSlotInput(req.body);
    if (problem) return res.status(400).json({ message: problem });

    if (!await canManageShop(req.user, req.body.shop_id)) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการร้านนี้' });
    }

    const slot = await insertSlot(pool, req.body);
    if (!slot) return res.status(409).json({ message: 'ช่วงเวลานี้มีอยู่แล้ว' });

    res.status(201).json({ message: 'สร้างช่วงเวลาสำเร็จ', slot });

  } catch (err) {
    sendError(res, err, 'Create slot error:');
  }
});


// ===================================================
// POST /api/slots/bulk - สร้างหลายช่วงเวลาพร้อมกัน
// ===================================================
router.post('/bulk', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const { slots } = req.body;

    if (!Array.isArray(slots) || slots.length === 0 || slots.length > 200) {
      return res.status(400).json({ message: 'กรุณาส่งข้อมูลเวลา (ไม่เกิน 200 รายการ)' });
    }

    // ตรวจทุกรายการและสิทธิ์ของทุกร้านก่อนเริ่มบันทึก
    for (const slot of slots) {
      const problem = checkSlotInput(slot || {});
      if (problem) return res.status(400).json({ message: problem });
    }
    for (const shopId of new Set(slots.map((s) => String(s.shop_id)))) {
      if (!await canManageShop(req.user, shopId)) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการร้านนี้' });
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const created = [];
      for (const slot of slots) {
        // รายการที่ซ้ำหรือทับกันให้ข้าม ไม่ล้มทั้งชุด
        await client.query('SAVEPOINT one_slot');
        try {
          const row = await insertSlot(client, slot);
          if (row) created.push(row);
        } catch (err) {
          if (err.message !== 'slot_overlap') throw err;
          await client.query('ROLLBACK TO SAVEPOINT one_slot');
        }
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
    sendError(res, err, 'Bulk create slots error:');
  }
});


// ===================================================
// DELETE /api/slots/:id - ลบช่วงเวลา (เฉพาะ owner)
// ===================================================
router.delete('/:id', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const slot = await client.query(
      `SELECT ts.*, s.owner_id FROM time_slots ts
       JOIN shops s ON ts.shop_id = s.id
       WHERE ts.id = $1 AND ts.deleted_at IS NULL
       FOR UPDATE OF ts`,
      [req.params.id]
    );

    let error = null;
    if (!slot.rows[0]) error = [404, 'ไม่พบช่วงเวลานี้'];
    else if (slot.rows[0].owner_id !== req.user.id && req.user.role !== 'admin') error = [403, 'คุณไม่มีสิทธิ์ลบช่วงเวลานี้'];
    else if (slot.rows[0].is_booked) error = [400, 'ไม่สามารถลบช่วงเวลาที่มีการจองแล้ว'];

    if (error) {
      await client.query('ROLLBACK');
      return res.status(error[0]).json({ message: error[1] });
    }

    // ถ้ามีประวัติการจองอ้างถึง ให้ซ่อนแทนการลบ
    const history = await client.query('SELECT 1 FROM bookings WHERE slot_id = $1 LIMIT 1', [req.params.id]);
    await client.query(
      history.rowCount ? 'UPDATE time_slots SET deleted_at = NOW() WHERE id = $1' : 'DELETE FROM time_slots WHERE id = $1',
      [req.params.id]
    );
    await client.query('COMMIT');
    res.json({ message: 'ลบช่วงเวลาสำเร็จ' });

  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err, 'Delete slot error:');
  } finally {
    client.release();
  }
});

module.exports = router;
