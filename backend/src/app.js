// ===================================================
// app.js - ไฟล์หลักของ Backend Server
// ===================================================

// โหลดตัวแปรจากไฟล์ .env
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

// สร้าง express application
const app = express();

// ===================================================
// 🌟 แก้ไข: ตั้งค่า Trust Proxy สำหรับรันบน Render 
// (แก้ Error 503 ทะเลาะกับ Rate Limit)
// ===================================================
app.set('trust proxy', 1);

// ===================================================
// OWASP A05: ตั้งค่า Security Headers ด้วย Helmet
// ===================================================
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' } 
}));

// ===================================================
// ตั้งค่า CORS - แก้ไขใหม่เพื่อการทดสอบ (เปิดอนุญาตทุกที่)
// ===================================================
app.use(cors({
  origin: '*', 
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true 
}));

// ===================================================
// OWASP A07: Rate Limiting - จำกัดจำนวน request
// ===================================================
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 100,                  
  message: { message: 'คุณส่งคำขอมากเกินไป กรุณารอสักครู่' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, 
  message: { message: 'ล็อกอินผิดหลายครั้งเกินไป กรุณารอ 15 นาที' }
});

app.use('/api', limiter);
app.use('/api/auth/login', authLimiter);

// ===================================================
// Middleware สำหรับแปลง request body เป็น JSON
// ===================================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ===================================================
// เปิดให้เข้าถึงโฟลเดอร์ uploads
// ===================================================
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ===================================================
// ลงทะเบียน Routes ทั้งหมด
// ===================================================
// app.use('/api/auth',          require('./routes/auth'));
// app.use('/api/shops',         require('./routes/shops'));
// app.use('/api/slots',         require('./routes/slots'));
// app.use('/api/bookings',      require('./routes/bookings'));
// app.use('/api/payments',      require('./routes/payments'));
// app.use('/api/notifications', require('./routes/notifications'));
// app.use('/api/admin',         require('./routes/admin'));
// (หมายเหตุ: ถ้าคุณมีไฟล์ route เหล่านี้อยู่จริง อย่าลืมเอาคอมเมนต์ // ข้างหน้าออกตอนใช้งานจริงนะครับ)

// ===================================================
// Route ทดสอบว่า server ทำงานอยู่ (UptimeRobot จะวิ่งมาเช็คที่นี่)
// ===================================================
app.get('/', (req, res) => {
  res.json({ message: '🔮 Fortune Booking API ทำงานอยู่!' });
});

// ===================================================
// Global Error Handler
// ===================================================
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'ไฟล์ใหญ่เกินไป (สูงสุด 5MB)' });
  }

  if (err.message && err.message.includes('อนุญาตเฉพาะไฟล์รูปภาพ')) {
    return res.status(400).json({ message: err.message });
  }

  res.status(500).json({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
});

// ===================================================
// เริ่มรัน Server
// ===================================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server รันอยู่ที่ port ${PORT}`);
});