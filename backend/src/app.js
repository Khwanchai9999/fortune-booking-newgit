// ===================================================
// app.js - ไฟล์หลักของ Backend Server
// ===================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { startReminderJob } = require('./services/reminder');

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
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ===================================================
// Rate Limit
// ===================================================
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { message: 'คุณส่งคำขอมากเกินไป กรุณารอสักครู่' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: 'ล็อกอินผิดหลายครั้งเกินไป กรุณารอ 15 นาที' },
});

app.use('/api', limiter);
app.use('/api/auth/login', authLimiter);

// ===================================================
// Body Parser
// ===================================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ===================================================
// LINE Webhook — ดัก userId เมื่อมีคนส่งข้อความหา Bot
// ===================================================
app.post('/webhook', (req, res) => {
  const events = req.body.events || [];
  events.forEach(event => {
    if (event.source?.userId) {
      console.log('👤 LINE User ID:', event.source.userId);
    }
  });
  res.sendStatus(200);
});

// ===================================================
// API Routes
// ===================================================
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
  console.error('Unhandled error:', err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'ไฟล์ใหญ่เกินไป (สูงสุด 5MB)' });
  }

  res.status(500).json({ message: 'เกิดข้อผิดพลาดภายในระบบ' });
});

// ===================================================
// Start Server
// ===================================================
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server รันอยู่ที่ port ${PORT}`);
  startReminderJob(); // ⏰ เริ่ม cron job แจ้งเตือนก่อนถึงนัด
});