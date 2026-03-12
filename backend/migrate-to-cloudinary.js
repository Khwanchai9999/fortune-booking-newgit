// ===================================================
// migrate-to-cloudinary.js
// Script ย้ายรูปเก่าจาก local uploads → Cloudinary
// รันครั้งเดียว: node migrate-to-cloudinary.js
// ===================================================

require('dotenv').config();
const cloudinary = require('cloudinary').v2;
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  console.log('🚀 เริ่ม migrate รูปภาพขึ้น Cloudinary...\n');

  // ดึงร้านทั้งหมดที่ยังใช้ path เก่า
  const shops = await pool.query(
    `SELECT id, name, image_url FROM shops WHERE image_url LIKE '/uploads/%'`
  );

  console.log(`พบร้านที่ต้องย้ายรูป: ${shops.rows.length} ร้าน`);

  for (const shop of shops.rows) {
    try {
      // แปลง path เช่น /uploads/shops/xxx.png → ./uploads/shops/xxx.png
      const localPath = path.join(__dirname, shop.image_url);

      if (!fs.existsSync(localPath)) {
        console.log(`⚠️  ไม่พบไฟล์: ${shop.image_url} (ร้าน: ${shop.name})`);
        continue;
      }

      // อัปโหลดขึ้น Cloudinary
      const result = await cloudinary.uploader.upload(localPath, {
        folder: 'fortune-booking/shops',
        transformation: [{ width: 800, height: 600, crop: 'limit' }],
      });

      // อัปเดต URL ใหม่ใน database
      await pool.query(
        'UPDATE shops SET image_url = $1 WHERE id = $2',
        [result.secure_url, shop.id]
      );

      console.log(`✅ ${shop.name} → ${result.secure_url}`);

    } catch (err) {
      console.error(`❌ ร้าน ${shop.name} ล้มเหลว:`, err.message);
    }
  }

  console.log('\n🏁 migrate รูปร้านเสร็จแล้ว\n');

  // ย้ายสลิปเก่าด้วย
  const payments = await pool.query(
    `SELECT id, slip_url FROM payments WHERE slip_url LIKE '/uploads/%'`
  );

  console.log(`พบสลิปที่ต้องย้าย: ${payments.rows.length} รายการ`);

  for (const payment of payments.rows) {
    try {
      const localPath = path.join(__dirname, payment.slip_url);

      if (!fs.existsSync(localPath)) {
        console.log(`⚠️  ไม่พบไฟล์: ${payment.slip_url}`);
        continue;
      }

      const result = await cloudinary.uploader.upload(localPath, {
        folder: 'fortune-booking/slips',
      });

      await pool.query(
        'UPDATE payments SET slip_url = $1 WHERE id = $2',
        [result.secure_url, payment.id]
      );

      console.log(`✅ slip id ${payment.id} → ${result.secure_url}`);

    } catch (err) {
      console.error(`❌ slip id ${payment.id} ล้มเหลว:`, err.message);
    }
  }

  console.log('\n✨ migrate ทั้งหมดเสร็จสิ้น!');
  await pool.end();
}

migrate().catch(console.error);