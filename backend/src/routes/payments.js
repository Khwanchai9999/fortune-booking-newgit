// ===================================================
// routes/payments.js
// จัดการ API เกี่ยวกับการชำระเงินแบบอัปโหลดสลิป และบัตรจำลอง
// ===================================================

const router = require('../utils/asyncRouter')();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { uploadSlip } = require('../middleware/upload');
const { sendLineMessage, messages, formatDate, formatTime } = require('../services/line');
const { MOCK_CARD_ENABLED } = require('../config/env');
const { isId, sendError } = require('../utils/validate');
const { slipRef, sqlHasSlip, fetchSlip } = require('../services/slips');

for (const name of ['id', 'bookingId']) {
  router.param(name, (req, res, next, value) =>
    isId(value) ? next() : res.status(404).json({ message: 'ไม่พบข้อมูล' }));
}

// สถานะการชำระเงินที่ลูกค้ายังส่งสลิปได้ (จ่ายแล้วหรือคืนเงินแล้วส่งซ้ำไม่ได้)
const SLIP_ALLOWED = ['pending', 'failed', 'reviewing'];

// ตรวจสิทธิ์และสถานะ "ก่อน" อัปโหลดไฟล์ขึ้น Cloudinary
async function checkSlipUpload(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT b.customer_id, b.status, p.status as payment_status
       FROM bookings b JOIN payments p ON p.booking_id = b.id WHERE b.id = $1`,
      [req.params.bookingId]
    );
    const booking = result.rows[0];
    if (!booking) return res.status(404).json({ message: 'ไม่พบการจองนี้' });
    if (booking.customer_id !== req.user.id) return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการการจองนี้' });
    if (booking.status === 'canceled') return res.status(400).json({ message: 'การจองนี้ถูกยกเลิกแล้ว' });
    if (!SLIP_ALLOWED.includes(booking.payment_status)) return res.status(400).json({ message: 'การจองนี้ชำระเงินเรียบร้อยแล้ว' });
    next();
  } catch (err) {
    sendError(res, err, 'Check slip error:');
  }
}

// ล็อกแถว payment + booking แล้วตรวจสิทธิ์เจ้าของร้าน ใช้กับอนุมัติ/ปฏิเสธ/เปลี่ยนสถานะ
async function withPayment(req, res, label, handler) {
  const client = await pool.connect();
  let after;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT p.*, b.customer_id, b.status as booking_status,
              s.owner_id, s.name as shop_name,
              u.line_user_id, u.name as customer_name, ts.date, ts.start_time
       FROM payments p
       JOIN bookings b ON p.booking_id = b.id
       JOIN shops s ON b.shop_id = s.id
       JOIN users u ON b.customer_id = u.id
       JOIN time_slots ts ON b.slot_id = ts.id
       WHERE p.id = $1
       FOR UPDATE OF p, b`,
      [req.params.id]
    );
    const p = result.rows[0];

    let error = null;
    if (!p) error = [404, 'ไม่พบข้อมูลการชำระเงิน'];
    else if (req.user.role === 'owner' && p.owner_id !== req.user.id) error = [403, 'คุณไม่มีสิทธิ์จัดการการจองนี้'];
    else ({ error = null, after } = await handler(client, p));

    if (error) {
      await client.query('ROLLBACK');
      return res.status(error[0]).json({ message: error[1] });
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    return sendError(res, err, label);
  } finally {
    client.release();
  }

  try { await after(); }
  catch (err) { console.error('Notify error:', err.message); res.json({ message: 'บันทึกสำเร็จ' }); }
}


// ===================================================
// GET /api/payments/booking/:bookingId - ดูสถานะการชำระเงิน
// ===================================================
router.get('/booking/:bookingId', authMiddleware, async (req, res) => {
  try {
    const { bookingId } = req.params;

    const payment = await pool.query(
      `SELECT p.id, p.booking_id, p.amount, p.status, p.paid_at, p.created_at, ${sqlHasSlip('p')},
              b.customer_id, s.owner_id
       FROM payments p
       JOIN bookings b ON p.booking_id = b.id
       JOIN shops s ON b.shop_id = s.id
       WHERE p.booking_id = $1`,
      [bookingId]
    );

    if (!payment.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลการชำระเงิน' });
    }

    const p = payment.rows[0];

    if (req.user.role === 'customer' && p.customer_id !== req.user.id) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ดูข้อมูลนี้' });
    }
    if (req.user.role === 'owner' && p.owner_id !== req.user.id) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ดูข้อมูลนี้' });
    }

    res.json({ payment: p });
  } catch (err) {
    console.error('Get payment error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// GET /api/payments/:id/slip - ดูรูปสลิป
// เฉพาะลูกค้าที่จ่าย เจ้าของร้านนั้น และแอดมิน
// ===================================================
router.get('/:id/slip', authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT p.slip_url, b.customer_id, s.owner_id
     FROM payments p
     JOIN bookings b ON p.booking_id = b.id
     JOIN shops s ON b.shop_id = s.id
     WHERE p.id = $1`,
    [req.params.id]
  );
  const p = result.rows[0];
  const { id, role } = req.user;
  const allowed = p && (role === 'admin' || p.customer_id === id || (role === 'owner' && p.owner_id === id));
  // ตอบเหมือนกันทั้งไม่มีข้อมูลและไม่มีสิทธิ์ ไม่ให้ไล่เดาเลขได้
  if (!allowed) return res.status(404).json({ message: 'ไม่พบสลิป' });

  let slip;
  try {
    slip = await fetchSlip(p.slip_url);
  } catch (err) {
    console.error('Fetch slip error:', err.response?.status || err.code); // ไม่ log URL ที่เซ็นแล้ว
    return res.status(502).json({ message: 'โหลดสลิปไม่สำเร็จ กรุณาลองใหม่' });
  }
  if (!slip) return res.status(404).json({ message: 'ไม่พบสลิป' });
  res.set({ 'Content-Type': slip.contentType, 'Content-Disposition': `inline; filename="slip.${slip.format}"` });
  res.send(slip.data);
});


// ===================================================
// POST /api/payments/:bookingId/slip - อัปโหลดสลิปชำระเงิน
// เปลี่ยนจาก paid ทันที → เป็น reviewing (รอเจ้าของร้านอนุมัติ)
// ===================================================
router.post('/:bookingId/slip',
  authMiddleware,
  roleMiddleware('customer'),
  checkSlipUpload,
  uploadSlip.single('slip'),
  async (req, res) => {
    try {
      const { bookingId } = req.params;

      if (!req.file) {
        return res.status(400).json({ message: 'กรุณาอัปโหลดสลิป' });
      }

      const slip_url = slipRef(req.file.filename, req.file.format);

      // ✅ เปลี่ยนเป็น 'reviewing' แทน 'paid' — รอเจ้าของร้านอนุมัติก่อน
      // เช็กสถานะซ้ำในคำสั่งเดียว กันกรณีถูกอนุมัติ/ยกเลิกระหว่างอัปโหลด
      const updated = await pool.query(
        `UPDATE payments p
         SET slip_url = $1, status = 'reviewing'
         FROM bookings b
         WHERE p.booking_id = $2 AND b.id = p.booking_id
           AND b.status <> 'canceled' AND p.status = ANY($3)`,
        [slip_url, bookingId, SLIP_ALLOWED]
      );
      if (!updated.rowCount) {
        return res.status(409).json({ message: 'สถานะการจองเปลี่ยนแล้ว กรุณารีเฟรชหน้า' });
      }

      // แจ้งเตือนลูกค้าในระบบว่าส่งสลิปแล้ว รอการตรวจสอบ
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [req.user.id, '📎 ส่งสลิปเรียบร้อย! กรุณารอเจ้าของร้านตรวจสอบ']
      );

      // แจ้งเตือนเจ้าของร้านว่ามีสลิปรออนุมัติ
      const ownerData = await pool.query(
        `SELECT s.owner_id, u.line_user_id, s.name as shop_name,
                cu.name as customer_name
         FROM bookings b
         JOIN shops s ON b.shop_id = s.id
         JOIN users u ON s.owner_id = u.id
         JOIN users cu ON b.customer_id = cu.id
         WHERE b.id = $1`,
        [bookingId]
      );

      if (ownerData.rows[0]) {
        const { owner_id, line_user_id, shop_name, customer_name } = ownerData.rows[0];

        // แจ้งเตือนเจ้าของร้านผ่าน LINE
        sendLineMessage(
          line_user_id,
          messages.slipPending(shop_name, customer_name)
        );

        // แจ้งเตือนในระบบ
        await pool.query(
          'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
          [owner_id, `📎 ลูกค้า "${customer_name}" ส่งสลิปรออนุมัติ กรุณาตรวจสอบ`]
        );

        // ── แจ้งเตือน admin ทุกคน ──
        const adminsSlip = await pool.query(
          `SELECT id, line_user_id FROM users WHERE role = 'admin' AND deleted_at IS NULL`
        );
        for (const admin of adminsSlip.rows) {
          if (admin.line_user_id) {
            sendLineMessage(admin.line_user_id, messages.adminSlipPending(shop_name, customer_name));
          }
          await pool.query(
            'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
            [admin.id, `📎 [ระบบ] ร้าน "${shop_name}" มีสลิปจาก "${customer_name}" รออนุมัติ`]
          );
        }
      }

      res.json({ message: 'อัปโหลดสลิปสำเร็จ! กรุณารอเจ้าของร้านตรวจสอบ' });

    } catch (err) {
      console.error('Upload slip error:', err);
      res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
    }
  }
);


// ===================================================
// PATCH /api/payments/:id/approve - อนุมัติสลิป (owner/admin)
// ===================================================
router.patch('/:id/approve', authMiddleware, roleMiddleware('owner', 'admin'), (req, res) =>
  withPayment(req, res, 'Approve payment error:', async (client, p) => {
    // ต้องเป็นสลิปที่รออนุมัติ และการจองยังไม่ถูกยกเลิก
    if (p.status !== 'reviewing') return { error: [400, 'สลิปนี้ไม่ได้อยู่ในสถานะรออนุมัติ'] };
    if (p.booking_status === 'canceled') return { error: [400, 'การจองนี้ถูกยกเลิกแล้ว'] };

    await client.query(`UPDATE payments SET status = 'paid', paid_at = NOW() WHERE id = $1`, [p.id]);
    await client.query(`UPDATE bookings SET status = 'confirmed' WHERE id = $1 AND status = 'pending'`, [p.booking_id]);

    return { after: async () => {
      // ส่ง LINE แจ้งลูกค้าว่าชำระเงินสำเร็จ
      sendLineMessage(p.line_user_id, messages.paymentReceived(p.shop_name, p.date, p.start_time));

      // ── แจ้งเตือน admin เมื่ออนุมัติสลิป ──
      const adminsApprove = await pool.query(`SELECT id, line_user_id FROM users WHERE role = 'admin' AND deleted_at IS NULL`);
      for (const admin of adminsApprove.rows) {
        if (admin.line_user_id) {
          sendLineMessage(
            admin.line_user_id,
            `✅ [ระบบ] อนุมัติสลิปแล้ว\n\nร้าน: ${p.shop_name}\nลูกค้า: ${p.customer_name || 'ลูกค้า'}\nวันที่: ${formatDate(p.date)} เวลา: ${formatTime(p.start_time)} น.`
          );
        }
        await pool.query('INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
          [admin.id, `✅ [ระบบ] อนุมัติสลิปของ "${p.customer_name || 'ลูกค้า'}" ร้าน "${p.shop_name}" แล้ว`]);
      }

      // แจ้งเตือนในระบบ
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [p.customer_id, `✅ สลิปได้รับการอนุมัติแล้ว! การจองร้าน "${p.shop_name}" ได้รับการยืนยัน 🎉`]
      );

      res.json({ message: 'อนุมัติสลิปสำเร็จ! การจองได้รับการยืนยัน' });

    } };
  })
);


// ===================================================
// PATCH /api/payments/:id/reject - ปฏิเสธสลิป (owner/admin)
// ===================================================
router.patch('/:id/reject', authMiddleware, roleMiddleware('owner', 'admin'), (req, res) =>
  withPayment(req, res, 'Reject payment error:', async (client, p) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : ''; // เหตุผล (optional)
    if (p.status !== 'reviewing') return { error: [400, 'สลิปนี้ไม่ได้อยู่ในสถานะรออนุมัติ'] };

    // รีเซ็ต payment กลับเป็น pending (ให้ลูกค้าส่งสลิปใหม่)
    await client.query(`UPDATE payments SET status = 'pending', slip_url = NULL WHERE id = $1`, [p.id]);

    return { after: async () => {
      // ส่ง LINE แจ้งลูกค้าว่าสลิปถูกปฏิเสธ
      const rejectMsg = reason
        ? `❌ สลิปถูกปฏิเสธ\n\nร้าน: ${p.shop_name}\nวันที่: ${formatDate(p.date)} เวลา: ${formatTime(p.start_time)}\n\nเหตุผล: ${reason}\n\nกรุณาส่งสลิปใหม่อีกครั้ง`
        : `❌ สลิปถูกปฏิเสธ\n\nร้าน: ${p.shop_name}\nวันที่: ${formatDate(p.date)} เวลา: ${formatTime(p.start_time)}\n\nกรุณาส่งสลิปใหม่อีกครั้ง`;

      sendLineMessage(p.line_user_id, rejectMsg);

      // แจ้งเตือนในระบบ
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [p.customer_id, `❌ สลิปถูกปฏิเสธ${reason ? `: ${reason}` : ''} กรุณาส่งสลิปใหม่`]
      );

      res.json({ message: 'ปฏิเสธสลิปสำเร็จ' });

    } };
  })
);


// ===================================================
// POST /api/payments/:bookingId/card - จ่ายด้วยบัตรจำลอง
// บัตรยืนยันทันที ไม่ต้องรออนุมัติ
// ===================================================
router.post('/:bookingId/card',
  authMiddleware,
  roleMiddleware('customer'),
  async (req, res) => {
    try {
      const { bookingId } = req.params;
      // บัตรจำลองใช้ได้เฉพาะตอนพัฒนา ห้ามใช้ยืนยันการชำระเงินจริง
      if (!MOCK_CARD_ENABLED) {
        return res.status(403).json({ message: 'ยังไม่เปิดรับชำระด้วยบัตร กรุณาโอนเงินและแนบสลิป' });
      }

      const { card_number, card_name, expiry, cvv } = req.body;

      if (!card_number || !card_name || !expiry || !cvv) {
        return res.status(400).json({ message: 'กรุณากรอกข้อมูลบัตรให้ครบ' });
      }

      const cleanCard = card_number.replace(/\s/g, '');
      if (cleanCard.length !== 16 || !/^\d+$/.test(cleanCard)) {
        return res.status(400).json({ message: 'เลขบัตรต้องมี 16 หลัก' });
      }

      if (!/^\d{3,4}$/.test(cvv)) {
        return res.status(400).json({ message: 'CVV ไม่ถูกต้อง' });
      }

      const booking = await pool.query(
        'SELECT customer_id, status FROM bookings WHERE id = $1',
        [bookingId]
      );

      if (!booking.rows[0]) {
        return res.status(404).json({ message: 'ไม่พบการจองนี้' });
      }

      if (booking.rows[0].customer_id !== req.user.id) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการการจองนี้' });
      }

      if (booking.rows[0].status === 'canceled') {
        return res.status(400).json({ message: 'การจองนี้ถูกยกเลิกแล้ว' });
      }

      const isForceFail = cleanCard.startsWith('0000');
      const isSuccess = !isForceFail && Math.random() > 0.1;

      if (!isSuccess) {
        return res.status(402).json({ message: 'บัตรถูกปฏิเสธ กรุณาตรวจสอบข้อมูลบัตรหรือใช้บัตรอื่น' });
      }

      const last4 = cleanCard.slice(-4);
      const now = new Date();

      await pool.query(
        `UPDATE payments
         SET status = 'paid', paid_at = $1, slip_url = $2
         WHERE booking_id = $3 AND status IN ('pending', 'failed')`,
        [now, `/card-payment/****${last4}`, bookingId]
      );

      await pool.query(
        "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
        [bookingId]
      );

      const customerData = await pool.query(
        `SELECT u.line_user_id, s.name as shop_name, ts.date, ts.start_time
         FROM bookings b
         JOIN users u ON b.customer_id = u.id
         JOIN shops s ON b.shop_id = s.id
         JOIN time_slots ts ON b.slot_id = ts.id
         WHERE b.id = $1`,
        [bookingId]
      );

      if (customerData.rows[0]) {
        const { line_user_id, shop_name, date, start_time } = customerData.rows[0];
        sendLineMessage(line_user_id, messages.paymentReceived(shop_name, date, start_time));
      }

      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [req.user.id, `ชำระเงินด้วยบัตร ****${last4} สำเร็จ! การจองได้รับการยืนยัน 🎉`]
      );

      res.json({ message: 'ชำระเงินสำเร็จ!', last4 });

    } catch (err) {
      console.error('Card payment error:', err);
      res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
    }
  }
);


// ===================================================
// PATCH /api/payments/:id/status - เจ้าของร้านอัปเดตสถานะ
// สถานะ paid ตั้งตรงๆ ไม่ได้ ต้องผ่านการอนุมัติสลิปเท่านั้น
// ===================================================
router.patch('/:id/status', authMiddleware, roleMiddleware('owner', 'admin'), (req, res) =>
  withPayment(req, res, 'Update payment status error:', async (client, p) => {
    const { status } = req.body;
    const from = { failed: ['pending', 'reviewing'], refunded: ['paid'] };
    if (!from[status]) return { error: [400, 'สถานะไม่ถูกต้อง'] };
    if (!from[status].includes(p.status)) return { error: [400, `เปลี่ยนจากสถานะ "${p.status}" ไม่ได้`] };

    await client.query('UPDATE payments SET status = $1 WHERE id = $2', [status, p.id]);
    return { after: async () => res.json({ message: `อัปเดตสถานะเป็น "${status}" สำเร็จ` }) };
  })
);

module.exports = router;
