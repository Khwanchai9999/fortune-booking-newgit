// ===================================================
// ไฟล์นี้ทำหน้าที่เชื่อมต่อกับฐานข้อมูล PostgreSQL (Supabase)
// เปรียบเหมือนการ "เปิดประตู" เข้าไปในฐานข้อมูล
// ===================================================

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  },
  max: 10,                        // connection สูงสุด 10 เส้น
  idleTimeoutMillis: 30000,       // ปิด connection ที่ไม่ใช้งานหลัง 30 วิ
  connectionTimeoutMillis: 10000, // timeout ถ้าเชื่อมไม่ได้ใน 10 วิ
  keepAlive: true,                // ping ไปเรื่อยๆ ไม่ให้ Supabase ตัด
  keepAliveInitialDelayMillis: 10000,
});

// จัดการ error ที่ระดับ pool (ป้องกัน crash)
pool.on('error', (err) => {
  console.error('❌ Database pool error:', err.message);
});

// ทดสอบการเชื่อมต่อตอนที่ server เริ่มทำงาน
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ เชื่อมต่อฐานข้อมูลไม่สำเร็จ:', err.message);
  } else {
    console.log('✅ เชื่อมต่อฐานข้อมูลสำเร็จ!');
    release();
  }
});

module.exports = pool;