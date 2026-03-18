// ===================================================
// routes/bookings.js
// จัดการ API เกี่ยวกับการจองคิวดูดวง
// หัวใจสำคัญ: ป้องกันเวลาชนกันด้วย Transaction
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { sendLineMessage, messages } = require('../services/line');


// ===================================================
// POST /api/bookings - จองคิว (เฉพาะลูกค้า)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('customer'), async (req, res) => {
  // ดึงข้อมูลการจองจาก request
  const { shop_id, slot_id, note, customer_reminder_minutes } = req.body;
  const customer_id = req.user.id;

  if (!shop_id || !slot_id) {
    return res.status(400).json({ message: 'กรุณาเลือกร้านและช่วงเวลา' });
  }

  // validate reminder: ต้องเป็น 1–1440 นาที (max 1 วัน)
  const reminderMins = customer_reminder_minutes ? parseInt(customer_reminder_minutes) : 60;
  if (isNaN(reminderMins) || reminderMins < 1 || reminderMins > 1440) {
    return res.status(400).json({ message: 'เวลาแจ้งเตือนต้องอยู่ระหว่าง 1–1440 นาที' });
  }

  // ใช้ client แบบ explicit เพื่อทำ Transaction
  // Transaction = ทำทุกอย่างหรือไม่ทำเลย (ป้องกันเวลาชนกัน)
  const client = await pool.connect();

  try {
    await client.query('BEGIN'); // เริ่ม transaction

    // ===== ขั้นที่ 1: ตรวจสอบว่าเวลาว่างไหม (ล็อคแถวนี้ไว้ก่อน) =====
    // FOR UPDATE = ล็อคแถวนี้ไม่ให้คนอื่น query ได้ในเวลาเดียวกัน
    // ป้องกันกรณีสองคนจองเวลาเดียวกันพร้อมกันพอดี
    const slotResult = await client.query(
      'SELECT * FROM time_slots WHERE id = $1 AND shop_id = $2 FOR UPDATE',
      [slot_id, shop_id]
    );

    // ไม่พบ slot นี้
    if (!slotResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'ไม่พบช่วงเวลานี้' });
    }

    // ถูกจองแล้ว!
    if (slotResult.rows[0].is_booked) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'ขออภัย เวลานี้ถูกจองแล้ว' });
    }

    // ===== ขั้นที่ 2: สร้างการจอง =====
    const bookingResult = await client.query(
      `INSERT INTO bookings (customer_id, shop_id, slot_id, note, customer_reminder_minutes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [customer_id, shop_id, slot_id, note, reminderMins]
    );
    const booking = bookingResult.rows[0];

    // ===== ขั้นที่ 3: ล็อคเวลาไม่ให้คนอื่นจองได้อีก =====
    await client.query(
      'UPDATE time_slots SET is_booked = true WHERE id = $1',
      [slot_id]
    );

    // ===== ขั้นที่ 4: ดึงข้อมูลร้านสำหรับแจ้งเตือน =====
    const shopResult = await client.query(
      'SELECT s.name, u.line_user_id FROM shops s JOIN users u ON s.owner_id = u.id WHERE s.id = $1',
      [shop_id]
    );
    const shop = shopResult.rows[0];
    const slot = slotResult.rows[0];

    // ===== ขั้นที่ 5: สร้าง payment record (รอชำระเงิน) =====
    // ดึงราคาจากร้าน
    const priceResult = await client.query('SELECT price FROM shops WHERE id = $1', [shop_id]);
    const price = priceResult.rows[0]?.price || 0;

    await client.query(
      'INSERT INTO payments (booking_id, amount) VALUES ($1, $2)',
      [booking.id, price]
    );

    await client.query('COMMIT'); // ✅ ทุกอย่างสำเร็จ บันทึกถาวร

    // ===== ขั้นที่ 6: แจ้งเตือน (ทำหลัง commit เพราะไม่เกี่ยวกับ transaction) =====
    // แจ้งเตือนลูกค้าผ่าน LINE
    const customerLineResult = await pool.query(
      'SELECT line_user_id FROM users WHERE id = $1', [customer_id]
    );
    const customerLineId = customerLineResult.rows[0]?.line_user_id;

    sendLineMessage(
      customerLineId,
      messages.bookingConfirmed(shop.name, slot.date, slot.start_time)
    );

    // สร้าง notification ในระบบ
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [customer_id, `จองคิวร้าน "${shop.name}" สำเร็จ! กรุณาชำระเงินภายใน 24 ชั่วโมง`]
    );

    res.status(201).json({
      message: 'จองคิวสำเร็จ! กรุณาชำระเงิน',
      booking: { ...booking, amount: price }
    });

  } catch (err) {
    await client.query('ROLLBACK'); // ❌ มีข้อผิดพลาด ยกเลิกทุกอย่าง
    console.error('Booking error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  } finally {
    client.release(); // คืน connection กลับ pool เสมอ
  }
});


// ===================================================
// GET /api/bookings/my - ดูการจองของตัวเอง (ลูกค้า)
// ===================================================
router.get('/my', authMiddleware, roleMiddleware('customer'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.*,
              s.name as shop_name, s.category,
              s.line_contact_url, s.line_id, s.contact_phone, s.contact_note,
              s.bank_name, s.bank_account, s.bank_account_name,
              ts.date, ts.start_time, ts.end_time,
              p.amount, p.status as payment_status, p.slip_url
       FROM bookings b
       JOIN shops s ON b.shop_id = s.id
       JOIN time_slots ts ON b.slot_id = ts.id
       LEFT JOIN payments p ON p.booking_id = b.id
       WHERE b.customer_id = $1
       ORDER BY ts.date DESC, ts.start_time DESC`,
      [req.user.id]
    );

    res.json({ bookings: result.rows });
  } catch (err) {
    console.error('Get my bookings error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/bookings/shop/:shopId - ดูการจองของร้าน (owner)
// ===================================================
router.get('/shop/:shopId', authMiddleware, roleMiddleware('owner', 'admin'), async (req, res) => {
  try {
    const { shopId } = req.params;

    // OWASP A01: เช็คว่าเป็นเจ้าของร้านนี้
    if (req.user.role === 'owner') {
      const shopCheck = await pool.query(
        'SELECT owner_id FROM shops WHERE id = $1', [shopId]
      );
      if (!shopCheck.rows[0] || shopCheck.rows[0].owner_id !== req.user.id) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ดูข้อมูลร้านนี้' });
      }
    }

    const result = await pool.query(
      `SELECT b.*,
              u.name as customer_name, u.phone as customer_phone,
              ts.date, ts.start_time, ts.end_time,
              p.id as payment_id, p.amount, p.status as payment_status, p.slip_url
       FROM bookings b
       JOIN users u ON b.customer_id = u.id
       JOIN time_slots ts ON b.slot_id = ts.id
       LEFT JOIN payments p ON p.booking_id = b.id
       WHERE b.shop_id = $1
       ORDER BY ts.date DESC, ts.start_time DESC`,
      [shopId]
    );

    res.json({ bookings: result.rows });
  } catch (err) {
    console.error('Get shop bookings error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PATCH /api/bookings/:id/status - เปลี่ยนสถานะการจอง
// ===================================================
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // ตรวจสอบ status ที่อนุญาต
    const allowedStatuses = ['confirmed', 'canceled', 'completed'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
    }

    // ดึงข้อมูลการจองพร้อมข้อมูลร้าน
    const bookingResult = await pool.query(
      `SELECT b.*, s.owner_id, s.name as shop_name,
              ts.date, ts.start_time, ts.end_time,
              u.line_user_id as customer_line_id
       FROM bookings b
       JOIN shops s ON b.shop_id = s.id
       JOIN time_slots ts ON b.slot_id = ts.id
       JOIN users u ON b.customer_id = u.id
       WHERE b.id = $1`,
      [id]
    );

    if (!bookingResult.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบการจองนี้' });
    }

    const booking = bookingResult.rows[0];

    // OWASP A01: ตรวจสิทธิ์
    // ลูกค้ายกเลิกได้เฉพาะการจองตัวเอง
    // เจ้าของร้านยืนยัน/เสร็จสิ้นได้เฉพาะร้านตัวเอง
    if (req.user.role === 'customer') {
      if (Number(booking.customer_id) !== Number(req.user.id) || status !== 'canceled') {
        return res.status(403).json({ message: 'ลูกค้ายกเลิกได้เท่านั้น' });
      }
    } else if (req.user.role === 'owner') {
      if (Number(booking.owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการการจองนี้' });
      }
    }

    // อัปเดตสถานะ
    await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2',
      [status, id]
    );

    // ถ้ายกเลิก ให้คืนเวลาว่าง
    if (status === 'canceled') {
      await pool.query(
        'UPDATE time_slots SET is_booked = false WHERE id = $1',
        [booking.slot_id]
      );

      // แจ้งเตือน LINE ว่าถูกยกเลิก
      sendLineMessage(
        booking.customer_line_id,
        messages.bookingCanceled(booking.shop_name, booking.date, booking.start_time)
      );
    }

    res.json({ message: `เปลี่ยนสถานะเป็น "${status}" สำเร็จ` });

  } catch (err) {
    console.error('Update booking status error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;