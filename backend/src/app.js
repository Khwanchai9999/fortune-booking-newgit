// ===================================================
// app.js - ไฟล์หลักของ Backend Server
// เปรียบเหมือน "ประตูหน้า" ของทั้งระบบ
//
// OWASP ที่ใช้ในไฟล์นี้:
// - A05 Security Misconfiguration: ใช้ helmet + CORS จำกัด
// - A07 Auth Failures: ใช้ rate limiter ป้องกัน brute force
// ===================================================

// โหลดตัวแปรจากไฟล์ .env ก่อนอื่นใดเลย
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

// สร้าง express application
const app = express();

// ===================================================
// OWASP A05: ตั้งค่า Security Headers ด้วย Helmet
// helmet ใส่ HTTP Headers ที่ทำให้ browser ปลอดภัยขึ้น
// ===================================================
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' } // อนุญาตให้ frontend โหลดรูปได้
}));

// ===================================================
// ตั้งค่า CORS - กำหนดว่า frontend ไหนเรียก API ได้บ้าง
// OWASP A05: ไม่อนุญาตทุก origin (ไม่ใช้ * ใน production)
// ===================================================
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true // อนุญาต cookies
}));

// ===================================================
// OWASP A07: Rate Limiting - จำกัดจำนวน request
// ป้องกัน brute force attack (ลอง password เยอะๆ)
// ===================================================
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 นาที
  max: 100,                  // สูงสุด 100 request ต่อ 15 นาที
  message: { message: 'คุณส่งคำขอมากเกินไป กรุณารอสักครู่' }
});

// Rate limit เข้มงวดกว่าสำหรับ auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, // login ได้สูงสุด 10 ครั้งต่อ 15 นาที
  message: { message: 'ล็อกอินผิดหลายครั้งเกินไป กรุณารอ 15 นาที' }
});

app.use('/api', limiter);
app.use('/api/auth/login', authLimiter);


// ===================================================
// Middleware สำหรับแปลง request body เป็น JSON
// ===================================================
app.use(express.json({ limit: '10mb' }));       // รับ JSON ได้สูงสุด 10MB
app.use(express.urlencoded({ extended: true })); // รับ form data ได้


// ===================================================
// เปิดให้เข้าถึงโฟลเดอร์ uploads (สำหรับรูปและสลิป)
// ===================================================
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));


// ===================================================
// ลงทะเบียน Routes ทั้งหมด
// ===================================================
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/shops',         require('./routes/shops'));
app.use('/api/slots',         require('./routes/slots'));
app.use('/api/bookings',      require('./routes/bookings'));
app.use('/api/payments',      require('./routes/payments'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin',         require('./routes/admin'));


// ===================================================
// Route ทดสอบว่า server ทำงานอยู่
// ===================================================
app.get('/', (req, res) => {
  res.json({ message: '🔮 Fortune Booking API ทำงานอยู่!' });
});


// ===================================================
// Global Error Handler - จัดการ error ทั้งหมดที่หลุดมา
// OWASP A05: ไม่แสดง stack trace ให้ผู้ใช้เห็น
// ===================================================
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);

  // ถ้า error มาจาก multer (อัปโหลดไฟล์)
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'ไฟล์ใหญ่เกินไป (สูงสุด 5MB)' });
  }

  if (err.message && err.message.includes('อนุญาตเฉพาะไฟล์รูปภาพ')) {
    return res.status(400).json({ message: err.message });
  }

  // Error อื่นๆ ไม่แสดงรายละเอียดให้ผู้ใช้เห็น (ความปลอดภัย)
  res.status(500).json({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
});


// ===================================================
// เริ่มรัน Server
// ===================================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server รันอยู่ที่ port ${PORT}`);
  console.log(`📍 เปิด http://localhost:${PORT} เพื่อทดสอบ`);
});
