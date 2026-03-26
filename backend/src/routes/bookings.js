// ===================================================
// routes/bookings.js
// จัดการ API เกี่ยวกับการจองคิวดูดวง
// หัวใจสำคัญ: ป้องกันเวลาชนกันด้วย Transaction
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { sendLineMessage, messages, formatDate, formatTime } = require('../services/line');


// ===================================================
// POST /api/bookings - จองคิว (เฉพาะลูกค้า)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('customer'), async (req, res) => {
  const { shop_id, slot_id, note, customer_reminder_minutes } = req.body;
  const customer_id = req.user.id;

  if (!shop_id || !slot_id) {
    return res.status(400).json({ message: 'กรุณาเลือกร้านและช่วงเวลา' });
  }

  const reminderMins = customer_reminder_minutes ? parseInt(customer_reminder_minutes) : 60;
  if (isNaN(reminderMins) || reminderMins < 1 || reminderMins > 1440) {
    return res.status(400).json({ message: 'เวลาแจ้งเตือนต้องอยู่ระหว่าง 1–1440 นาที' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const slotResult = await client.query(
      'SELECT * FROM time_slots WHERE id = $1 AND shop_id = $2 FOR UPDATE',
      [slot_id, shop_id]
    );

    if (!slotResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'ไม่พบช่วงเวลานี้' });
    }

    if (slotResult.rows[0].is_booked) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'ขออภัย เวลานี้ถูกจองแล้ว' });
    }

    const slot = slotResult.rows[0];
    const nowBKK = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
    const slotDateTime = new Date(`${slot.date}T${slot.start_time}+07:00`);
    if (slotDateTime <= nowBKK) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'ขออภัย ช่วงเวลานี้ผ่านไปแล้ว ไม่สามารถจองได้' });
    }

    const bookingResult = await client.query(
      `INSERT INTO bookings (customer_id, shop_id, slot_id, note, customer_reminder_minutes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [customer_id, shop_id, slot_id, note, reminderMins]
    );
    const booking = bookingResult.rows[0];

    await client.query(
      'UPDATE time_slots SET is_booked = true WHERE id = $1',
      [slot_id]
    );

    const shopResult = await client.query(
      'SELECT s.name, s.owner_id, u.line_user_id FROM shops s JOIN users u ON s.owner_id = u.id WHERE s.id = $1',
      [shop_id]
    );
    const shop = shopResult.rows[0];

    const priceResult = await client.query('SELECT price FROM shops WHERE id = $1', [shop_id]);
    const price = priceResult.rows[0]?.price || 0;

    await client.query(
      'INSERT INTO payments (booking_id, amount) VALUES ($1, $2)',
      [booking.id, price]
    );

    await client.query('COMMIT');

    const customerLineResult = await pool.query(
      'SELECT line_user_id, name FROM users WHERE id = $1', [customer_id]
    );
    const customerLineId = customerLineResult.rows[0]?.line_user_id;
    const customerName = customerLineResult.rows[0]?.name || 'ลูกค้า';

    sendLineMessage(
      customerLineId,
      messages.bookingConfirmed(shop.name, slot.date, slot.start_time)
    );

    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [customer_id, `🔮 จองคิวร้าน "${shop.name}" สำเร็จ! กรุณาชำระเงินภายใน 24 ชั่วโมง`]
    );

    // ── แจ้งเตือนเจ้าของร้านเมื่อมีการจองใหม่ ──
    if (shop.line_user_id) {
      sendLineMessage(
        shop.line_user_id,
        messages.newBooking(shop.name, customerName, slot.date, slot.start_time)
      );
    }
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [shop.owner_id, `🔔 มีการจองใหม่จากลูกค้า "${customerName}" เวลา ${String(slot.start_time).slice(0,5)} น.`]
    );

    // ── แจ้งเตือน admin ทุกคนเมื่อมีการจองใหม่ ──
    const admins = await pool.query(
      `SELECT id, line_user_id FROM users WHERE role = 'admin'`
    );
    for (const admin of admins.rows) {
      if (admin.line_user_id) {
        sendLineMessage(
          admin.line_user_id,
          messages.adminNewBooking(shop.name, customerName, slot.date, slot.start_time)
        );
      }
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [admin.id, `🔔 [ระบบ] มีการจองใหม่ ร้าน "${shop.name}" ลูกค้า "${customerName}"`]
      );
    }

    res.status(201).json({
      message: 'จองคิวสำเร็จ! กรุณาชำระเงิน',
      booking: { ...booking, amount: price }
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Booking error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  } finally {
    client.release();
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

    const allowedStatuses = ['confirmed', 'canceled', 'completed'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
    }

    const bookingResult = await pool.query(
      `SELECT b.*, s.owner_id, s.name as shop_name,
              ts.date, ts.start_time, ts.end_time,
              u.line_user_id as customer_line_id,
              u.name as customer_name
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

    // ── ตรวจสิทธิ์ ──
    if (req.user.role === 'customer') {
      // ลูกค้ายกเลิกได้เฉพาะการจองของตัวเอง และทำได้แค่ status=canceled
      if (Number(booking.customer_id) !== Number(req.user.id) || status !== 'canceled') {
        return res.status(403).json({ message: 'ลูกค้ายกเลิกได้เท่านั้น' });
      }
      // ลูกค้ายกเลิกได้เฉพาะสถานะ pending หรือ confirmed (รวมถึงหลังอนุมัติสลิปแล้ว)
      if (!['pending', 'confirmed'].includes(booking.status)) {
        return res.status(400).json({ message: `ไม่สามารถยกเลิกได้ การจองมีสถานะ "${booking.status}"` });
      }
    } else if (req.user.role === 'owner') {
      if (Number(booking.owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการการจองนี้' });
      }
      // owner ทำไม่ได้กับการจองที่จบแล้ว
      if (['canceled', 'completed'].includes(booking.status)) {
        return res.status(400).json({ message: `การจองนี้มีสถานะ "${booking.status}" แล้ว` });
      }
    }
    // admin ไม่มีข้อจำกัดเพิ่มเติม

    await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2',
      [status, id]
    );

    if (status === 'canceled') {
      // คืน slot
      await pool.query(
        'UPDATE time_slots SET is_booked = false WHERE id = $1',
        [booking.slot_id]
      );

      // ── แจ้งลูกค้า ──
      sendLineMessage(
        booking.customer_line_id,
        messages.bookingCanceled(booking.shop_name, booking.date, booking.start_time)
      );
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [booking.customer_id, `❌ การจองร้าน "${booking.shop_name}" วันที่ ${formatDate(booking.date)} เวลา ${formatTime(booking.start_time)} น. ถูกยกเลิกแล้ว`]
      );

      // ── แจ้งเจ้าของร้าน (เมื่อลูกค้าหรือ admin เป็นคนยกเลิก) ──
      if (req.user.role !== 'owner') {
        const ownerResult = await pool.query(
          'SELECT line_user_id FROM users WHERE id = $1', [booking.owner_id]
        );
        const ownerLineId = ownerResult.rows[0]?.line_user_id;
        if (ownerLineId) {
          sendLineMessage(
            ownerLineId,
            `❌ มีการยกเลิกการจอง!\n\n` +
            `ร้าน: ${booking.shop_name}\n` +
            `ลูกค้า: ${booking.customer_name || 'ลูกค้า'}\n` +
            `วันที่: ${formatDate(booking.date)}\n` +
            `เวลา: ${formatTime(booking.start_time)} น.`
          );
        }
        await pool.query(
          'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
          [booking.owner_id, `❌ ลูกค้า "${booking.customer_name || 'ลูกค้า'}" ยกเลิกการจอง วันที่ ${formatDate(booking.date)} เวลา ${formatTime(booking.start_time)} น.`]
        );
      }

      // ── แจ้ง admin ทุกคน (เมื่อลูกค้าหรือ owner เป็นคนยกเลิก) ──
      if (req.user.role !== 'admin') {
        const admins = await pool.query(
          `SELECT id, line_user_id FROM users WHERE role = 'admin'`
        );
        for (const admin of admins.rows) {
          if (admin.line_user_id) {
            sendLineMessage(
              admin.line_user_id,
              `❌ [ระบบ] มีการยกเลิกการจอง\n\n` +
              `ร้าน: ${booking.shop_name}\n` +
              `ลูกค้า: ${booking.customer_name || 'ลูกค้า'}\n` +
              `วันที่: ${formatDate(booking.date)}\n` +
              `เวลา: ${formatTime(booking.start_time)} น.`
            );
          }
          await pool.query(
            'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
            [admin.id, `❌ [ระบบ] ยกเลิกการจอง ร้าน "${booking.shop_name}" ลูกค้า "${booking.customer_name || 'ลูกค้า'}"`]
          );
        }
      }
    }

    res.json({ message: `เปลี่ยนสถานะเป็น "${status}" สำเร็จ` });

  } catch (err) {
    console.error('Update booking status error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PATCH /api/bookings/:id/reschedule - เลื่อนนัด
// ===================================================
router.patch('/:id/reschedule', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { new_slot_id } = req.body;

  if (!new_slot_id) {
    return res.status(400).json({ message: 'กรุณาเลือกช่วงเวลาใหม่' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT b.*, s.name as shop_name, s.owner_id,
              u.line_user_id as customer_line_id,
              u.name as customer_name
       FROM bookings b
       JOIN shops s ON b.shop_id = s.id
       JOIN users u ON b.customer_id = u.id
       WHERE b.id = $1
       FOR UPDATE`,
      [id]
    );

    if (!bookingResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'ไม่พบการจองนี้' });
    }

    const booking = bookingResult.rows[0];

    const role = req.user.role;
    if (role === 'customer' && Number(booking.customer_id) !== Number(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์เลื่อนการจองนี้' });
    }
    if (role === 'owner' && Number(booking.owner_id) !== Number(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์เลื่อนการจองของร้านนี้' });
    }

    if (['canceled', 'completed'].includes(booking.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message: `ไม่สามารถเลื่อนนัดได้ เนื่องจากการจองมีสถานะ "${booking.status}"`
      });
    }

    if (Number(booking.slot_id) === Number(new_slot_id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'ช่วงเวลาใหม่ต้องแตกต่างจากช่วงเวลาเดิม' });
    }

    const newSlotResult = await client.query(
      'SELECT * FROM time_slots WHERE id = $1 FOR UPDATE',
      [new_slot_id]
    );

    if (!newSlotResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'ไม่พบช่วงเวลาที่ต้องการเลื่อนไป' });
    }

    const newSlot = newSlotResult.rows[0];

    if (Number(newSlot.shop_id) !== Number(booking.shop_id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'ช่วงเวลาใหม่ต้องอยู่ในร้านเดิม' });
    }

    if (newSlot.is_booked) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'ขออภัย ช่วงเวลาที่เลือกถูกจองไปแล้ว กรุณาเลือกช่วงเวลาอื่น' });
    }

    await client.query(
      'UPDATE time_slots SET is_booked = false WHERE id = $1',
      [booking.slot_id]
    );
    await client.query(
      'UPDATE time_slots SET is_booked = true WHERE id = $1',
      [new_slot_id]
    );
    await client.query(
      'UPDATE bookings SET slot_id = $1 WHERE id = $2',
      [new_slot_id, id]
    );

    await client.query('COMMIT');

    // ── แจ้งลูกค้า ──
    sendLineMessage(
      booking.customer_line_id,
      `📅 เลื่อนนัดสำเร็จ!\n\n` +
      `🏪 ร้าน: ${booking.shop_name}\n` +
      `📅 วันใหม่: ${formatDate(newSlot.date)}\n` +
      `🕐 เวลาใหม่: ${formatTime(newSlot.start_time)} - ${formatTime(newSlot.end_time)} น.`
    );

    // ── แจ้งเจ้าของร้าน ──
    const ownerRes = await pool.query(
      'SELECT line_user_id FROM users WHERE id = $1', [booking.owner_id]
    );
    const ownerLineId = ownerRes.rows[0]?.line_user_id;
    if (ownerLineId) {
      sendLineMessage(
        ownerLineId,
        `📅 มีการเลื่อนนัด!\n\n` +
        `ร้าน: ${booking.shop_name}\n` +
        `ลูกค้า: ${booking.customer_name || 'ลูกค้า'}\n` +
        `📅 วันใหม่: ${formatDate(newSlot.date)}\n` +
        `🕐 เวลาใหม่: ${formatTime(newSlot.start_time)} - ${formatTime(newSlot.end_time)} น.`
      );
    }
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [booking.owner_id, `📅 ลูกค้า "${booking.customer_name || 'ลูกค้า'}" เลื่อนนัดเป็นวันที่ ${formatDate(newSlot.date)} เวลา ${formatTime(newSlot.start_time)} น.`]
    );

    // ── แจ้ง admin ทุกคน ──
    const admins = await pool.query(
      `SELECT id, line_user_id FROM users WHERE role = 'admin'`
    );
    for (const admin of admins.rows) {
      if (admin.line_user_id) {
        sendLineMessage(
          admin.line_user_id,
          `📅 [ระบบ] มีการเลื่อนนัด\n\n` +
          `ร้าน: ${booking.shop_name}\n` +
          `ลูกค้า: ${booking.customer_name || 'ลูกค้า'}\n` +
          `📅 วันใหม่: ${formatDate(newSlot.date)}\n` +
          `🕐 เวลาใหม่: ${formatTime(newSlot.start_time)} - ${formatTime(newSlot.end_time)} น.`
        );
      }
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [admin.id, `📅 [ระบบ] เลื่อนนัด ร้าน "${booking.shop_name}" ลูกค้า "${booking.customer_name || 'ลูกค้า'}" วันใหม่ ${formatDate(newSlot.date)}`]
      );
    }

    res.json({
      message: 'เลื่อนนัดสำเร็จ!',
      booking_id: id,
      new_slot: {
        id: newSlot.id,
        date: newSlot.date,
        start_time: newSlot.start_time,
        end_time: newSlot.end_time,
      }
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reschedule error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  } finally {
    client.release();
  }
});


module.exports = router;