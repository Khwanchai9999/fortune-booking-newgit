// ===================================================
// services/reminder.js
// Cron job ส่งแจ้งเตือนก่อนถึงนัดหมายตามที่ตั้งไว้
// ===================================================

const cron = require('node-cron');
const pool = require('../db');
const { sendLineMessage } = require('./line');

const startReminderJob = () => {
  // รันทุก 1 นาที
  cron.schedule('* * * * *', async () => {
    try {
      // ดึง bookings ที่ยังไม่ได้ส่ง reminder และใกล้ถึงเวลานัด
      const result = await pool.query(`
        SELECT
          ts.id as slot_id,
          ts.date,
          ts.start_time,
          ts.reminder_minutes,
          u.line_user_id,
          u.id as customer_id,
          u.name as customer_name,
          s.name as shop_name
        FROM time_slots ts
        JOIN bookings b ON b.slot_id = ts.id
        JOIN users u ON b.customer_id = u.id
        JOIN shops s ON b.shop_id = s.id
        WHERE
          ts.reminder_sent = false
          AND b.status = 'confirmed'
          AND (ts.date + ts.start_time) > NOW()
          AND (ts.date + ts.start_time) <= NOW() + (ts.reminder_minutes || ' minutes')::INTERVAL
      `);

      for (const row of result.rows) {
        // ส่ง LINE แจ้งเตือน
        if (row.line_user_id) {
          const hours = Math.floor(row.reminder_minutes / 60);
          const mins = row.reminder_minutes % 60;
          const timeLabel = hours > 0
            ? (mins > 0 ? `${hours} ชั่วโมง ${mins} นาที` : `${hours} ชั่วโมง`)
            : `${mins} นาที`;

          await sendLineMessage(
            row.line_user_id,
            `⏰ แจ้งเตือน! อีก ${timeLabel} มีนัดหมาย\n\nร้าน: ${row.shop_name}\nวันที่: ${row.date}\nเวลา: ${row.start_time}\n\nอย่าลืมนะครับ/ค่ะ 🔮`
          );
        }

        // บันทึกว่าส่งแล้ว ไม่ส่งซ้ำ
        await pool.query(
          'UPDATE time_slots SET reminder_sent = true WHERE id = $1',
          [row.slot_id]
        );

        // แจ้งเตือนในระบบด้วย
        await pool.query(
          'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
          [row.customer_id, `⏰ แจ้งเตือน: ใกล้ถึงนัดหมายที่ร้าน "${row.shop_name}" แล้ว!`]
        );

        console.log(`✅ ส่ง reminder ให้ ${row.customer_name} ร้าน ${row.shop_name}`);
      }

    } catch (err) {
      console.error('❌ Reminder job error:', err.message);
    }
  });

  console.log('⏰ Reminder job เริ่มทำงานแล้ว (ทุก 1 นาที)');
};

module.exports = { startReminderJob };