// ===================================================
// routes/payments.js
// จัดการ API เกี่ยวกับการชำระเงินแบบอัปโหลดสลิป
// ===================================================

const router = require('express').Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const multer = require('multer');
const { sendLineMessage, messages } = require('../services/line');

// ===================================================
// ตั้งค่า multer สำหรับอัปโหลดสลิป
// ===================================================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/slips/'); // บันทึกในโฟลเดอร์ uploads/slips/
  },
  filename: (req, file, cb) => {
    // ตั้งชื่อไฟล์ใหม่เพื่อไม่ให้ชนกัน
    const ext = file.originalname.split('.').pop();
    cb(null, `slip-${Date.now()}.${ext}`);
  }
});

// กรองเฉพาะไฟล์รูปภาพ (OWASP A05)
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('อนุญาตเฉพาะไฟล์รูปภาพ'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // สูงสุด 5MB
});


// ===================================================
// GET /api/payments/booking/:bookingId - ดูสถานะการชำระเงิน
// ===================================================
router.get('/booking/:bookingId', authMiddleware, async (req, res) => {
  try {
    const { bookingId } = req.params;

    // ตรวจสิทธิ์: ดูได้เฉพาะการจองของตัวเอง หรือเจ้าของร้าน
    const payment = await pool.query(
      `SELECT p.*, b.customer_id, s.owner_id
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

    // ตรวจสิทธิ์: ต้องเป็นลูกค้าเจ้าของหรือเจ้าของร้านหรือ admin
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
// POST /api/payments/:bookingId/slip - อัปโหลดสลิปชำระเงิน
// ===================================================
router.post('/:bookingId/slip',
  authMiddleware,
  roleMiddleware('customer'),
  upload.single('slip'), // รับไฟล์ชื่อ 'slip' 1 ไฟล์
  async (req, res) => {
    try {
      const { bookingId } = req.params;

      // ตรวจว่ามีไฟล์ที่อัปโหลดไหม
      if (!req.file) {
        return res.status(400).json({ message: 'กรุณาอัปโหลดสลิป' });
      }

      // ตรวจว่าการจองนี้เป็นของลูกค้าคนนี้
      const booking = await pool.query(
        'SELECT customer_id, status FROM bookings WHERE id = $1',
        [bookingId]
      );

      if (!booking.rows[0]) {
        return res.status(404).json({ message: 'ไม่พบการจองนี้' });
      }

      // OWASP A01: ตรวจสิทธิ์
      if (booking.rows[0].customer_id !== req.user.id) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์จัดการการจองนี้' });
      }

      if (booking.rows[0].status === 'canceled') {
        return res.status(400).json({ message: 'การจองนี้ถูกยกเลิกแล้ว' });
      }

      // บันทึก path ของสลิปและเปลี่ยนสถานะเป็น paid
      const slip_url = `/uploads/slips/${req.file.filename}`;
      const now = new Date();

      await pool.query(
        `UPDATE payments
         SET slip_url = $1, status = 'paid', paid_at = $2
         WHERE booking_id = $3`,
        [slip_url, now, bookingId]
      );

      // เปลี่ยนสถานะการจองเป็น confirmed
      await pool.query(
        "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
        [bookingId]
      );

      // แจ้งเตือนลูกค้าผ่าน LINE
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

      // สร้าง notification ในระบบ
      await pool.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [req.user.id, 'ได้รับการชำระเงินแล้ว! การจองได้รับการยืนยัน 🎉']
      );

      res.json({
        message: 'อัปโหลดสลิปสำเร็จ! การจองได้รับการยืนยัน',
        slip_url
      });

    } catch (err) {
      console.error('Upload slip error:', err);
      res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
    }
  }
);


// ===================================================
// PATCH /api/payments/:id/status - เจ้าของร้านอัปเดตสถานะ
// เช่น ถ้าสลิปไม่ถูกต้องให้ failed หรือ refunded
// ===================================================
router.patch('/:id/status',
  authMiddleware,
  roleMiddleware('owner', 'admin'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const allowed = ['paid', 'failed', 'refunded'];
      if (!allowed.includes(status)) {
        return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
      }

      await pool.query(
        'UPDATE payments SET status = $1 WHERE id = $2',
        [status, id]
      );

      res.json({ message: `อัปเดตสถานะเป็น "${status}" สำเร็จ` });
    } catch (err) {
      console.error('Update payment status error:', err);
      res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
    }
  }
);

module.exports = router;
