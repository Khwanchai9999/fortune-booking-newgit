// ===================================================
// routes/bookings.js
// จัดการ API เกี่ยวกับการจองคิวดูดวง
// หัวใจสำคัญ: ป้องกันเวลาชนกันด้วย Transaction
// ===================================================

const router = require('../utils/asyncRouter')();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { sendLineMessage, messages, formatDate, formatTime } = require('../services/line');
const { isId, sqlFutureSlot, sendError } = require('../utils/validate');
const { sqlHasSlip } = require('../services/slips');

// id ใน URL ต้องเป็นตัวเลขเท่านั้น
for (const name of ['id', 'shopId']) {
  router.param(name, (req, res, next, value) =>
    isId(value) ? next() : res.status(404).json({ message: 'ไม่พบข้อมูล' }));
}

// แจ้งเตือนเป็นงานเสริม ถ้าพลาดต้องไม่ทำให้การจองที่ COMMIT แล้วกลายเป็น error
async function notifySafely(task) {
  try { await task(); }
  catch (err) { console.error('Notify error:', err.message); }
}


// ===================================================
// POST /api/bookings - จองคิว (เฉพาะลูกค้า)
// ===================================================
router.post('/', authMiddleware, roleMiddleware('customer'), async (req, res) => {
  const { shop_id, slot_id, note, customer_reminder_minutes } = req.body;
  const customer_id = req.user.id;

  if (!isId(shop_id) || !isId(slot_id)) {
    return res.status(400).json({ message: 'กรุณาเลือกร้านและช่วงเวลา' });
  }
  if (note && (typeof note !== 'string' || note.length > 1000)) {
    return res.status(400).json({ message: 'หมายเหตุต้องยาวไม่เกิน 1000 ตัวอักษร' });
  }

  const reminderMins = customer_reminder_minutes ? parseInt(customer_reminder_minutes) : 60;
  if (isNaN(reminderMins) || reminderMins < 1 || reminderMins > 1440) {
    return res.status(400).json({ message: 'เวลาแจ้งเตือนต้องอยู่ระหว่าง 1–1440 นาที' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // ล็อกแถวช่วงเวลา ป้องกันการจองซ้ำเมื่อมีคำขอเข้ามาพร้อมกัน
    const slotResult = await client.query(
      `SELECT ts.*, ${sqlFutureSlot('ts')} AS is_future
       FROM time_slots ts
       JOIN shops s ON s.id = ts.shop_id
       WHERE ts.id = $1 AND ts.shop_id = $2 AND ts.deleted_at IS NULL
         AND s.is_active = true AND s.deleted_at IS NULL
       FOR UPDATE OF ts`,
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
    // ตรวจเวลาที่ผ่านแล้วด้วยเวลาไทยจากฐานข้อมูล
    if (!slot.is_future) {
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

    const priceResult = await client.query('SELECT price, bank_name, bank_account, bank_account_name FROM shops WHERE id = $1', [shop_id]);
    const { price: shopPrice, ...bank } = priceResult.rows[0];
    const price = shopPrice || 0;

    await client.query(
      'INSERT INTO payments (booking_id, amount) VALUES ($1, $2)',
      [booking.id, price]
    );

    await client.query('COMMIT');

    await notifySafely(async () => {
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
      `SELECT id, line_user_id FROM users WHERE role = 'admin' AND deleted_at IS NULL`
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
    });

    res.status(201).json({
      message: 'จองคิวสำเร็จ! กรุณาชำระเงิน',
      booking: { ...booking, amount: price },
      bank, // บัญชีรับโอน ส่งให้เฉพาะลูกค้าที่จองแล้ว
    });

  } catch (err) {
    await client.query('ROLLBACK');
    // unique index bookings_one_active_per_slot คือด่านสุดท้ายกันจองซ้ำ
    if (err.code === '23505') return res.status(409).json({ message: 'ขออภัย เวลานี้ถูกจองแล้ว' });
    sendError(res, err, 'Booking error:');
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
              p.amount, p.status as payment_status, ${sqlHasSlip('p')}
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
              p.id as payment_id, p.amount, p.status as payment_status, ${sqlHasSlip('p')}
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
  const { id } = req.params;
  const { status } = req.body;

  const allowedStatuses = ['confirmed', 'canceled', 'completed'];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
  }

  // สถานะที่เปลี่ยนต่อได้ — canceled และ completed เป็นสถานะสิ้นสุด
  // (การจองที่ยกเลิกแล้วคืนเวลาไปแล้ว ถ้ายืนยันกลับจะชนกับคนที่จองใหม่)
  const transitions = {
    pending:   ['confirmed', 'canceled'],
    confirmed: ['completed', 'canceled'],
  };

  const client = await pool.connect();
  let booking;

  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT b.*, s.owner_id, s.name as shop_name,
              ts.date, ts.start_time, ts.end_time,
              u.line_user_id as customer_line_id,
              u.name as customer_name
       FROM bookings b
       JOIN shops s ON b.shop_id = s.id
       JOIN time_slots ts ON b.slot_id = ts.id
       JOIN users u ON b.customer_id = u.id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [id]
    );

    booking = bookingResult.rows[0];
    const role = req.user.role;
    let denied = null;

    // ── ตรวจสิทธิ์ ──
    if (!booking) {
      denied = [404, 'ไม่พบการจองนี้'];
    } else if (role === 'customer') {
      // ลูกค้ายกเลิกได้เฉพาะการจองของตัวเอง และทำได้แค่ status=canceled
      if (booking.customer_id !== req.user.id || status !== 'canceled') {
        denied = [403, 'ลูกค้ายกเลิกได้เท่านั้น'];
      }
    } else if (role === 'owner' && booking.owner_id !== req.user.id) {
      denied = [403, 'คุณไม่มีสิทธิ์จัดการการจองนี้'];
    }

    if (!denied && !transitions[booking.status]?.includes(status)) {
      denied = [400, `ไม่สามารถเปลี่ยนสถานะได้ การจองมีสถานะ "${booking.status}"`];
    }

    if (denied) {
      await client.query('ROLLBACK');
      return res.status(denied[0]).json({ message: denied[1] });
    }

    await client.query('UPDATE bookings SET status = $1 WHERE id = $2', [status, id]);
    if (status === 'canceled') {
      // คืน slot ใน transaction เดียวกัน
      await client.query('UPDATE time_slots SET is_booked = false WHERE id = $1', [booking.slot_id]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    return sendError(res, err, 'Update booking status error:');
  } finally {
    client.release();
  }

  await notifySafely(async () => {
    if (status === 'canceled') {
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
          `SELECT id, line_user_id FROM users WHERE role = 'admin' AND deleted_at IS NULL`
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

  });

  res.json({ message: `เปลี่ยนสถานะเป็น "${status}" สำเร็จ` });
});


// ===================================================
// PATCH /api/bookings/:id/reschedule - เลื่อนนัด
// ===================================================
router.patch('/:id/reschedule', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { new_slot_id } = req.body;

  if (!isId(new_slot_id)) {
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
      `SELECT ts.*, ${sqlFutureSlot('ts')} AS is_future
       FROM time_slots ts WHERE ts.id = $1 AND ts.deleted_at IS NULL FOR UPDATE`,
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

    if (!newSlot.is_future) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'ขออภัย ช่วงเวลานี้ผ่านไปแล้ว' });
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
      // รีเซ็ตการแจ้งเตือนหลังเปลี่ยนเวลานัด
      `UPDATE bookings SET slot_id = $1, customer_reminder_sent = false,
              owner_reminder_sent = false, arrival_notification_sent = false
       WHERE id = $2`,
      [new_slot_id, id]
    );

    await client.query('COMMIT');

    await notifySafely(async () => {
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
      `SELECT id, line_user_id FROM users WHERE role = 'admin' AND deleted_at IS NULL`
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
    });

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
    if (err.code === '23505') return res.status(409).json({ message: 'ขออภัย ช่วงเวลาที่เลือกถูกจองไปแล้ว กรุณาเลือกช่วงเวลาอื่น' });
    sendError(res, err, 'Reschedule error:');
  } finally {
    client.release();
  }
});


module.exports = router;