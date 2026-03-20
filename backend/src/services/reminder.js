// ===================================================
// services/reminder.js
// Cron job ส่งแจ้งเตือนก่อนถึงนัดหมาย
// ===================================================

const cron = require('node-cron');
const pool = require('../db');
const { sendLineMessage, messages } = require('./line');

const minutesToLabel = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} ชั่วโมง ${m} นาที`;
  if (h > 0)          return `${h} ชั่วโมง`;
  return `${m} นาที`;
};

const startReminderJob = () => {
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
// แจ้งเตือนลูกค้า
// ใช้ TIMESTAMP WITH TIME ZONE เพื่อความแม่นยำ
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
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok' > NOW()
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok'
          <= NOW() + (b.customer_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    const timeLabel = minutesToLabel(row.customer_reminder_minutes);

    if (row.line_user_id) {
      await sendLineMessage(
        row.line_user_id,
        messages.reminderCustomer(row.shop_name, row.date, row.start_time, timeLabel)
      );
    }

    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [row.customer_id,
       `⏰ อีก ${timeLabel} มีนัดดูดวงที่ร้าน "${row.shop_name}" เวลา ${String(row.start_time).slice(0,5)} น.`]
    );

    await pool.query(
      'UPDATE bookings SET customer_reminder_sent = true WHERE id = $1',
      [row.booking_id]
    );

    console.log(`✅ [Customer Reminder] ${row.customer_name} → ${row.shop_name}`);
  }
};

// ===================================================
// แจ้งเตือนร้านค้า
// ===================================================
const sendOwnerReminders = async () => {
  const result = await pool.query(`
    SELECT
      b.id          AS booking_id,
      s.owner_reminder_minutes,
      s.owner_id,
      ts.date,
      ts.start_time,
      u_customer.name      AS customer_name,
      u_owner.line_user_id AS owner_line_id,
      u_owner.name         AS owner_name,
      s.name               AS shop_name
    FROM bookings b
    JOIN time_slots ts    ON b.slot_id = ts.id
    JOIN shops s          ON b.shop_id = s.id
    JOIN users u_owner    ON s.owner_id = u_owner.id
    JOIN users u_customer ON b.customer_id = u_customer.id
    WHERE
      b.owner_reminder_sent = false
      AND b.status = 'confirmed'
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok' > NOW()
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok'
          <= NOW() + (s.owner_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    const timeLabel = minutesToLabel(row.owner_reminder_minutes);

    if (row.owner_line_id) {
      await sendLineMessage(
        row.owner_line_id,
        messages.reminderOwner(row.customer_name, row.date, row.start_time, timeLabel)
      );
    }

    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [row.owner_id,
       `🏪 อีก ${timeLabel} มีลูกค้า "${row.customer_name}" มานัดเวลา ${String(row.start_time).slice(0,5)} น.`]
    );

    await pool.query(
      'UPDATE bookings SET owner_reminder_sent = true WHERE id = $1',
      [row.booking_id]
    );

    console.log(`✅ [Owner Reminder] ${row.owner_name} ← ${row.customer_name}`);
  }
};

module.exports = { startReminderJob };
