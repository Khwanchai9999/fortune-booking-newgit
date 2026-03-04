// ===================================================
// ไฟล์นี้ทำหน้าที่เชื่อมต่อกับฐานข้อมูล PostgreSQL (Supabase)
// เปรียบเหมือนการ "เปิดประตู" เข้าไปในฐานข้อมูล
// ===================================================

// โหลด library สำหรับคุยกับ PostgreSQL
const { Pool } = require('pg');

// โหลดค่าจากไฟล์ .env (เช่น DATABASE_URL)
require('dotenv').config();

// สร้าง "pool" คือการเปิดการเชื่อมต่อหลายๆ เส้นพร้อมกัน
// เพื่อรองรับผู้ใช้หลายคนในเวลาเดียวกัน
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    // จำเป็นสำหรับการเชื่อมต่อกับ Supabase
    rejectUnauthorized: false
  }
});

// ทดสอบการเชื่อมต่อตอนที่ server เริ่มทำงาน
pool.connect((err) => {
  if (err) {
    console.error('❌ เชื่อมต่อฐานข้อมูลไม่สำเร็จ:', err.message);
  } else {
    console.log('✅ เชื่อมต่อฐานข้อมูลสำเร็จ!');
  }
});

// ส่งออก pool เพื่อให้ไฟล์อื่นนำไปใช้ query ข้อมูลได้
module.exports = pool;
