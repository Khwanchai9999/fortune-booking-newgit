// ===================================================
// ไฟล์นี้ทำหน้าที่เชื่อมต่อกับฐานข้อมูล PostgreSQL (Neon)
// เปรียบเหมือนการ "เปิดประตู" เข้าไปในฐานข้อมูล
// ===================================================

const { Pool } = require('pg');
require('dotenv').config();
const { connectionOptions } = require('./config');

const pool = new Pool({
  ...connectionOptions(process.env.DATABASE_URL),
  max: 5,                         // server ตัวเดียว 5 เส้นพอ และไม่กินโควตา Neon
  idleTimeoutMillis: 30000,       // ปิด connection ที่ไม่ใช้งานหลัง 30 วิ
  connectionTimeoutMillis: 15000, // เผื่อเวลาให้ Neon ตื่นจาก scale-to-zero
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

// จัดการ error ที่ระดับ pool (ป้องกัน crash)
pool.on('error', (err) => {
  console.error('❌ Database pool error:', err.message);
});

module.exports = pool;
