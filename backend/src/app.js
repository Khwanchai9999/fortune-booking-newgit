// ===================================================
// app.js - ไฟล์หลักของ Backend Server
// ===================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { startReminderJob, wakeReminders } = require('./services/reminder');
const { ENABLE_REMINDER_JOB, LINE_SEND_ENABLED, EMAIL_SEND_ENABLED, isProduction } = require('./config/env');
const pool = require('./db');
const clientKey = require('./utils/clientKey');

// ไม่ยอมเริ่มถ้าไม่มีกุญแจเซ็น token ที่แข็งแรงพอ
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET ต้องยาวอย่างน้อย 32 ตัวอักษร');
}

const app = express();

// ===================================================
// Trust Proxy สำหรับ Render
// ===================================================
app.set('trust proxy', 1);

// ===================================================
// Security Headers
// ===================================================
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ===================================================
// CORS
// ===================================================
app.use(
  cors({
    // อนุญาตเฉพาะหน้าเว็บของเรา (ใส่หลายโดเมนได้ คั่นด้วย ,)
    origin: (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:5173')
      .split(',').map((o) => o.trim().replace(/\/$/, '')),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ===================================================
// Health Check ของ Render — ไม่แตะฐานข้อมูล เพื่อให้ Neon ได้พัก
// ===================================================
app.get('/healthz', (req, res) => res.json({ status: 'ok' }));

// ===================================================
// Rate Limit
// ===================================================
const limiter = rateLimit({
  keyGenerator: clientKey,
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  message: { message: 'คุณส่งคำขอมากเกินไป กรุณารอสักครู่' },
});

const authLimiter = rateLimit({
  keyGenerator: clientKey,
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true, // นับเฉพาะครั้งที่ผิด
  message: { message: 'ล็อกอินผิดหลายครั้งเกินไป กรุณารอ 15 นาที' },
});

app.use('/api', limiter);
// คำตอบมีข้อมูลส่วนตัว ห้ามเบราว์เซอร์หรือ proxy เก็บไว้
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api/auth/login', authLimiter);
app.use(['/api/auth/forgot-password', '/api/auth/reset-password'], rateLimit({
  keyGenerator: clientKey,
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'คุณส่งคำขอมากเกินไป กรุณารอสักครู่' },
}));

// ===================================================
// Body Parser
// ===================================================
app.use(express.json({ limit: '200kb' })); // ไฟล์ส่งผ่าน multipart จึงไม่ต้องรับ JSON ใหญ่
app.use(express.urlencoded({ extended: true, limit: '200kb' }));

// ===================================================
// LINE Webhook — ดัก userId เมื่อมีคนส่งข้อความหา Bot
// ===================================================
app.post('/webhook', (req, res) => {
  const events = Array.isArray(req.body?.events) ? req.body.events : [];
  // แสดง userId เฉพาะตอนพัฒนา ไม่เก็บลง log ของ production
  if (!isProduction) {
    events.forEach(event => {
      if (event.source?.userId) {
        console.log('👤 LINE User ID:', event.source.userId);
      }
    });
  }
  res.sendStatus(200);
});

// ===================================================
// API Routes
// ===================================================
// ข้อมูลเปลี่ยน (เช่น จอง เลื่อนนัด อนุมัติสลิป) ให้งานแจ้งเตือนคำนวณเวลาใหม่
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET') res.on('finish', wakeReminders);
  next();
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/shops', require('./routes/shops'));
app.use('/api/slots', require('./routes/slots'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));

// ===================================================
// Health Check Route
// ===================================================
app.get('/', (req, res) => {
  res.json({ message: '🔮 Fortune Booking API ทำงานอยู่!' });
});

// ===================================================
// Global Error Handler
// ===================================================
app.use((err, req, res, next) => {
  // ห้าม log ทั้ง object เพราะ error จาก JSON เสียมีเนื้อหาที่ผู้ใช้ส่งมา (อาจมีรหัสผ่าน)
  console.error('Unhandled error:', err.code || err.type || '', err.message);
  if (res.headersSent) return next(err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'ไฟล์ใหญ่เกินไป (สูงสุด 5MB)' });
  }

  if (err.type?.startsWith('entity.')) {
    return res.status(err.status || 400).json({ message: 'รูปแบบข้อมูลไม่ถูกต้อง' });
  }

  // error จากข้อมูลที่ผู้ใช้ส่งมา เช่น ชนิดไฟล์ผิด
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ message: err.message });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ message: 'อัปโหลดไฟล์ไม่ถูกต้อง' });
  }

  res.status(500).json({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
});

// ===================================================
// Start Server
// ===================================================
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server รันอยู่ที่ port ${PORT}`);
  if (ENABLE_REMINDER_JOB) startReminderJob(); // ⏰ เริ่ม cron job แจ้งเตือนก่อนถึงนัด
  else console.log('⏸️  Reminder job ปิดอยู่ (ตั้ง ENABLE_REMINDER_JOB=true เพื่อเปิด)');
  console.log(`📨 ส่งจริง: LINE ${LINE_SEND_ENABLED ? 'เปิด' : 'ปิด'}, อีเมล ${EMAIL_SEND_ENABLED ? 'เปิด' : 'ปิด'}`);
});

// Render ส่ง SIGTERM ตอน deploy ใหม่: รับงานที่ค้างให้จบก่อนปิด
function shutdown() {
  setTimeout(() => process.exit(1), 20000).unref();
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
