// ===================================================
// สวิตช์เปิด/ปิดบริการภายนอก — ค่าเริ่มต้นคือ "ปิด"
// เพื่อไม่ให้การรันในเครื่องส่งข้อความถึงผู้ใช้จริง
// ===================================================

require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';
const on = (name) => process.env[name] === 'true';

// URL จำลองใช้ได้เฉพาะตอนทดสอบ production ใช้ของจริงเสมอ
const testUrl = (name, real) => (!isProduction && process.env[name]) || real;

module.exports = {
  isProduction,
  LINE_SEND_ENABLED: on('LINE_SEND_ENABLED'),
  EMAIL_SEND_ENABLED: on('EMAIL_SEND_ENABLED'),
  ENABLE_REMINDER_JOB: on('ENABLE_REMINDER_JOB'),
  MOCK_CARD_ENABLED: on('ENABLE_MOCK_CARD') && !isProduction, // บัตรจำลองปิดใน production เสมอ
  LINE_API_BASE: testUrl('LINE_API_BASE', 'https://api.line.me'),
  BREVO_API_URL: testUrl('BREVO_API_URL', 'https://api.brevo.com/v3/smtp/email'),
};
