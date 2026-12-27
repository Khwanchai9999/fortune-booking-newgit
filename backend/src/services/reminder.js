// ===================================================
// services/reminder.js
// Cron job ส่งแจ้งเตือนก่อนถึงนัดหมาย
// ===================================================

const cron = require('node-cron');
const pool = require('../db');
const { sendLineMessage, messages, formatDate, formatTime } = require('./line');

const minutesToLabel = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} ชั่วโมง ${m} นาที`;
  if (h > 0)          return `${h} ชั่วโมง`;
  return `${m} นาที`;
};

// ไม่อ่านฐานข้อมูลทุกนาที เพื่อให้ Neon ได้พัก: จำเวลาแจ้งเตือนถัดไปไว้
// ตื่นอย่างน้อยทุก 1 ชั่วโมง เผื่อมีการแก้ข้อมูลที่ไม่ได้ผ่าน API ตัวนี้
const MAX_SLEEP_MS = 60 * 60 * 1000;
let nextCheckAt = 0;
let changes = 0;

// เรียกเมื่อมีการแก้ข้อมูล รอบถัดไปจะคำนวณเวลาใหม่
const wakeReminders = () => { nextCheckAt = 0; changes += 1; };

const findNextDue = async () => {
  const result = await pool.query(`
    WITH upcoming AS (
      SELECT (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok' AS start_at,
             b.customer_reminder_minutes, s.owner_reminder_minutes,
             b.customer_reminder_sent, b.owner_reminder_sent, b.arrival_notification_sent
      FROM bookings b
      JOIN time_slots ts ON b.slot_id = ts.id
      JOIN shops s       ON b.shop_id = s.id
      WHERE b.status = 'confirmed'
    )
    SELECT MIN(due) AS due FROM (
      SELECT start_at - make_interval(mins => customer_reminder_minutes::int) AS due
      FROM upcoming WHERE customer_reminder_sent = false AND start_at > NOW()
      UNION ALL
      SELECT start_at - make_interval(mins => owner_reminder_minutes::int)
      FROM upcoming WHERE owner_reminder_sent = false AND start_at > NOW()
      UNION ALL
      SELECT start_at
      FROM upcoming WHERE arrival_notification_sent = false AND start_at >= NOW() - INTERVAL '2 minutes'
    ) d
  `);
  return result.rows[0].due;
};

// ทำเครื่องหมายว่าส่งแล้ว "ก่อน" ส่งจริง ถ้า server รีสตาร์ตกลางทางหรือมีสองตัวทำงานพร้อมกัน
// ข้อความจะไม่ถูกส่งซ้ำ (แลกกับโอกาสพลาดหนึ่งข้อความ ซึ่งดีกว่ารบกวนลูกค้า)
const claim = async (bookingId, column) => {
  const result = await pool.query(
    `UPDATE bookings SET ${column} = true WHERE id = $1 AND ${column} = false`, [bookingId]
  );
  return result.rowCount === 1;
};

// คืน true เมื่อรอบนี้ได้ตรวจฐานข้อมูลจริง
const runDueReminders = async (now = Date.now()) => {
  if (now < nextCheckAt) return false;
  const seen = changes;
  await sendCustomerReminders();
  await sendOwnerReminders();
  await sendArrivalNotifications();
  const due = await findNextDue();
  // ถ้ามีการแก้ข้อมูลระหว่างตรวจ ให้ตรวจใหม่รอบหน้า
  if (seen === changes) {
    nextCheckAt = Math.min(due ? due.getTime() : Infinity, now + MAX_SLEEP_MS);
  }
  return true;
};

const startReminderJob = () => {
  cron.schedule('* * * * *', async () => {
    try {
      await runDueReminders();
    } catch (err) {
      console.error('❌ Reminder job error:', err.message);
    }
  });
  console.log('⏰ Reminder job เริ่มทำงานแล้ว');
};

// ===================================================
// แจ้งเตือนลูกค้า (ก่อนถึงเวลา)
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
      AND u.deleted_at IS NULL
      AND b.status = 'confirmed'
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok' > NOW()
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok'
          <= NOW() + (b.customer_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    if (!await claim(row.booking_id, 'customer_reminder_sent')) continue;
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

    console.log(`✅ [Customer Reminder] booking ${row.booking_id}`);
  }
};

// ===================================================
// แจ้งเตือนร้านค้า (ก่อนถึงเวลา)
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
      AND u_owner.deleted_at IS NULL
      AND b.status = 'confirmed'
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok' > Now()
      AND (ts.date::date + ts.start_time::time) AT TIME ZONE 'Asia/Bangkok'
          <= NOW() + (s.owner_reminder_minutes || ' minutes')::INTERVAL
  `);

  for (const row of result.rows) {
    if (!await claim(row.booking_id, 'owner_reminder_sent')) continue;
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

    console.log(`✅ [Owner Reminder] booking ${row.booking_id}`);
  }
};

// ===================================================
// แจ้งเตือนตอนถึงเวลานัดจริงๆ — ส่งข้อมูลติดต่อร้านให้ลูกค้า
// trigger: เมื่อเวลาปัจจุบัน >= เวลานัด (ภายใน window 1 นาที)
// ===================================================
const sendArrivalNotifications = async () => {
  const result = await pool.query(`
    SELECT
      b.id          AS booking_id,
      b.customer_id,
      ts.date,
      ts.start_time,
      u.name        AS customer_name,
      u.line_user_id,
      s.name        AS shop_name,
      s.line_contact_url,
      s.line_id,
      s.contact_phone,
      s.contact_note
    FROM bookings b
    JOIN time_slots ts ON b.slot_id = ts.id
    JOIN users u       ON b.customer_id = u.id
    JOIN shops s       ON b.shop_id = s.id
    WHERE
      b.arrival_notification_sent = false
      AND u.deleted_at IS NULL
      AND b.status = 'confirmed'
      AND (ts.date::date + ts.start_time::time)
          <= (NOW() AT TIME ZONE 'Asia/Bangkok')::timestamp
      AND (ts.date::date + ts.start_time::time)
          >= (NOW() AT TIME ZONE 'Asia/Bangkok')::timestamp - INTERVAL '2 minutes'
  `);

  for (const row of result.rows) {
    if (!await claim(row.booking_id, 'arrival_notification_sent')) continue;
    // สร้างข้อความพร้อมข้อมูลติดต่อร้าน
    let contactInfo = '';
    if (row.line_contact_url) contactInfo += `\n💬 LINE ร้าน: ${row.line_contact_url}`;
    if (row.line_id)          contactInfo += `\n🪪 LINE ID: ${row.line_id}`;
    if (row.contact_phone)    contactInfo += `\n📞 โทร: ${row.contact_phone}`;
    if (row.contact_note)     contactInfo += `\n📌 ${row.contact_note}`;

    const arrivalMsg =
      `🔮 ถึงเวลานัดแล้ว!\n\n` +
      `ร้าน: ${row.shop_name}\n` +
      `วันที่: ${formatDate(row.date)}\n` +
      `เวลา: ${formatTime(row.start_time)} น.\n` +
      `\n── ช่องทางติดต่อร้าน ──${contactInfo}\n\n` +
      `พบกันตามนัดหมายเลยครับ/ค่ะ 🙏`;

    if (row.line_user_id) {
      await sendLineMessage(row.line_user_id, arrivalMsg);
    }

    await pool.query(
      'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
      [row.customer_id,
       `🔮 ถึงเวลานัดที่ร้าน "${row.shop_name}" แล้ว! เวลา ${String(row.start_time).slice(0,5)} น.`]
    );

    console.log(`✅ [Arrival] booking ${row.booking_id}`);
  }
};

module.exports = { startReminderJob, wakeReminders, runDueReminders, sendCustomerReminders, sendOwnerReminders, sendArrivalNotifications };