// ===================================================
// config/line.js  ── ไฟล์ใหม่
// รวม URL และค่าคงที่สำหรับ LINE Login OAuth 2.0
// ===================================================

const LINE_LOGIN_CHANNEL_ID     = process.env.LINE_LOGIN_CHANNEL_ID;
const LINE_LOGIN_CHANNEL_SECRET = process.env.LINE_LOGIN_CHANNEL_SECRET;

// Callback URL ที่ LINE จะ redirect กลับมาหลัง user อนุญาต
// ต้องตรงกับที่ตั้งไว้ใน LINE Developers Console
const LINE_CALLBACK_URL =
  process.env.LINE_CALLBACK_URL ||
  'http://localhost:5000/api/auth/line/callback';

// URL ที่ Backend จะ redirect ไปหลัง login สำเร็จ/ล้มเหลว
const FRONTEND_URL =
  process.env.FRONTEND_URL || 'http://localhost:5173';

module.exports = {
  LINE_LOGIN_CHANNEL_ID,
  LINE_LOGIN_CHANNEL_SECRET,
  LINE_CALLBACK_URL,
  FRONTEND_URL,
};