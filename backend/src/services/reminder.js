// ===================================================
// services/reminder.js
// Cron job ส่งแจ้งเตือนก่อนถึงนัดหมาย
// แยกเป็น 2 งาน:
//   1. แจ้งเตือนลูกค้า → ใช้ bookings.customer_reminder_minutes
//   2. แจ้งเตือนร้านค้า → ใช้ shops.owner_reminder_minutes
// ===================================================

const cron = require('node-cron');
const pool = require('../db');
const { sendLineMessage } = require('./line');

// helper: แปลงนาทีเป็น label ภาษาไทย เช่น 90 → "1 ชั่วโมง 30 นาที"
const minutesToLabel = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} ชั่วโมง ${m} นาที`;
  if (h > 0)          return `${h} ชั่วโมง`;
  return `${m} นาที`;
};

const startReminderJob = () => {
  // รันทุก 1 นาที
  cron.schedule('* * * * *', async () => {
    try {
      await sendCustomerReminders();
      await sendOwnerReminders();
    } catch (err) {
      console.error('❌ Reminder job error:', err.message);
    }
  });

  console.log('⏰ Reminder job เริ่มทำงานแล้ว (ทุก 1 นาที)');
};

// ===================================================
// ส่งแจ้งเตือนลูกค้า
// เงื่อนไข: ยังไม่ส่ง + confirmed + ใกล้ถึงเวลาตาม customer_reminder_minutes
// ===================================================
const sendCustomerReminders = async () => {
  const result = await pool.query(`
    SELECT
      b.id          AS booking_id,
      b.customer_reminder_minutes,
      b.customer_id,
      ts.date,
      ts.start_time,
      u.name        AS customer_name,
      u.line_user_id,
      s.name        AS shop_name
    FROM bookings b
    JOIN time_slots ts ON b.slot_id = ts.id
    JOIN users u       ON b.customer_id = u.id
    JOIN shops s       ON b.shop_id = s.id
    WHERE
      b.customer_reminder_sent = false
      AND b.status = 'confirmed'
      AND (ts.date + ts.start_time)  > NOW()
      AND (ts.date + ts.start_time) <= NOW() + (b.customer_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    const timeLabel = minutesToLabel(row.customer_reminder_minutes);

    // ส่ง LINE ถ้าเชื่อมแล้ว
    if (row.line_user_id) {
      await sendLineMessage(
        row.line_user_id,
        `⏰ แจ้งเตือน! อีก ${timeLabel} มีนัดหมาย\n\n` +
        `ร้าน: ${row.shop_name}\n` +
        `วันที่: ${String(row.date).slice(0, 10)}\n` +
        `เวลา: ${String(row.start_time).slice(0, 5)} น.\n\n` +
        `อย่าลืมนะครับ/ค่ะ 🔮`
      );
    }

    // แจ้งเตือนใน app เสมอ (ไม่ว่าจะเชื่อม LINE หรือไม่)
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [row.customer_id,
       `⏰ อีก ${timeLabel} มีนัดดูดวงที่ร้าน "${row.shop_name}" เวลา ${String(row.start_time).slice(0, 5)} น.`]
    );

    // mark ว่าส่งแล้ว
    await pool.query(
      'UPDATE bookings SET customer_reminder_sent = true WHERE id = $1',
      [row.booking_id]
    );

    console.log(`✅ [Customer] ส่ง reminder ให้ ${row.customer_name} → ร้าน ${row.shop_name}`);
  }
};

// ===================================================
// ส่งแจ้งเตือนร้านค้า
// เงื่อนไข: ยังไม่ส่ง + confirmed + ใกล้ถึงเวลาตาม shops.owner_reminder_minutes
// ===================================================
const sendOwnerReminders = async () => {
  const result = await pool.query(`
    SELECT
      b.id          AS booking_id,
      s.owner_reminder_minutes,
      s.owner_id,
      ts.date,
      ts.start_time,
      u_customer.name AS customer_name,
      u_owner.line_user_id AS owner_line_id,
      u_owner.name        AS owner_name,
      s.name        AS shop_name
    FROM bookings b
    JOIN time_slots ts  ON b.slot_id = ts.id
    JOIN shops s        ON b.shop_id = s.id
    JOIN users u_owner  ON s.owner_id = u_owner.id
    JOIN users u_customer ON b.customer_id = u_customer.id
    WHERE
      b.owner_reminder_sent = false
      AND b.status = 'confirmed'
      AND (ts.date + ts.start_time)  > NOW()
      AND (ts.date + ts.start_time) <= NOW() + (s.owner_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    const timeLabel = minutesToLabel(row.owner_reminder_minutes);

    // ส่ง LINE ถ้าเจ้าของร้านเชื่อม LINE แล้ว
    if (row.owner_line_id) {
      await sendLineMessage(
        row.owner_line_id,
        `🏪 แจ้งเตือนร้าน! อีก ${timeLabel} มีลูกค้ามานัด\n\n` +
        `ลูกค้า: ${row.customer_name}\n` +
        `วันที่: ${String(row.date).slice(0, 10)}\n` +
        `เวลา: ${String(row.start_time).slice(0, 5)} น.\n\n` +
        `เตรียมตัวให้พร้อมนะครับ/ค่ะ ✨`
      );
    }

    // แจ้งเตือนใน app สำหรับร้านเสมอ
    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [row.owner_id,
       `🏪 อีก ${timeLabel} มีลูกค้า "${row.customer_name}" มานัดเวลา ${String(row.start_time).slice(0, 5)} น.`]
    );

    // mark ว่าส่งแล้ว
    await pool.query(
      'UPDATE bookings SET owner_reminder_sent = true WHERE id = $1',
      [row.booking_id]
    );

    console.log(`✅ [Owner] ส่ง reminder ให้ ${row.owner_name} → ลูกค้า ${row.customer_name}`);
  }
};

module.exports = { startReminderJob };