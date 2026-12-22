// ===================================================
// services/line.js
// ===================================================

const axios = require('axios');
const { LINE_SEND_ENABLED, LINE_API_BASE } = require('../config/env');

const sendLineMessage = async (lineUserId, message) => {
  if (!lineUserId) return;
  if (!LINE_SEND_ENABLED) {
    console.log('🔕 [dry-run] ไม่ได้ส่ง LINE (LINE_SEND_ENABLED ไม่ได้เปิด)');
    return;
  }
  try {
    await axios.post(
      `${LINE_API_BASE}/v2/bot/message/push`,
      { to: lineUserId, messages: [{ type: 'text', text: message }] },
      {
        headers: {
          'Authorization': `Bearer ${process.env.LINE_CHANNEL_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    console.log('✅ ส่ง LINE สำเร็จ →', lineUserId.slice(0, 8) + '...');
  } catch (err) {
    console.error('❌ ส่ง LINE ไม่สำเร็จ:', err.response?.data || err.message);
  }
};

// ── helper: แปลง date/time ให้อ่านง่าย ──────────────
// date อาจมาเป็น Date object หรือ string "2026-03-26" หรือ "Thu Mar 26 2026 ..."
const formatDate = (date) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date).slice(0, 10);
  return d.toLocaleDateString('th-TH', {
    year: 'numeric', month: 'long', day: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
};

// start_time อาจมาเป็น "10:00:00" หรือ "10:00"
const formatTime = (time) => String(time).slice(0, 5);

// ── ข้อความแจ้งเตือนแต่ละประเภท ──────────────────────
const messages = {

  // ลูกค้าจองสำเร็จ
  bookingConfirmed: (shopName, date, startTime) =>
    `🔮 จองคิวสำเร็จแล้ว!\n\n` +
    `ร้าน: ${shopName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.\n\n` +
    `กรุณาชำระเงินเพื่อยืนยันการจองครับ/ค่ะ`,

  // ลูกค้าชำระเงินสำเร็จ (อนุมัติสลิปแล้ว)
  paymentReceived: (shopName, date, startTime) =>
    `✅ ได้รับการชำระเงินแล้ว!\n\n` +
    `ร้าน: ${shopName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.\n\n` +
    `พบกันตามนัดหมายครับ/ค่ะ 🙏`,

  // ลูกค้ายกเลิกการจอง
  bookingCanceled: (shopName, date, startTime) =>
    `❌ การจองถูกยกเลิก\n\n` +
    `ร้าน: ${shopName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.`,

  // แจ้งเตือนก่อนถึงนัด (ลูกค้า)
  reminderCustomer: (shopName, date, startTime, timeLabel) =>
    `⏰ แจ้งเตือน! อีก ${timeLabel} มีนัดหมาย\n\n` +
    `ร้าน: ${shopName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.\n\n` +
    `อย่าลืมนะครับ/ค่ะ 🔮`,

  // แจ้งเตือนก่อนถึงนัด (ร้านค้า)
  reminderOwner: (customerName, date, startTime, timeLabel) =>
    `🏪 แจ้งเตือนร้าน! อีก ${timeLabel} มีลูกค้ามานัด\n\n` +
    `ลูกค้า: ${customerName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.\n\n` +
    `เตรียมตัวให้พร้อมนะครับ/ค่ะ ✨`,

  // แจ้งร้านค้าเมื่อมีการจองใหม่
  newBooking: (shopName, customerName, date, startTime) =>
    `🔔 มีการจองใหม่!\n\n` +
    `ร้าน: ${shopName}\n` +
    `ลูกค้า: ${customerName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.\n\n` +
    `กรุณาเข้าระบบเพื่อตรวจสอบครับ/ค่ะ`,

  // แจ้งร้านค้าเมื่อมีสลิปรออนุมัติ
  slipPending: (shopName, customerName) =>
    `📎 มีสลิปรออนุมัติ!\n\n` +
    `ร้าน: ${shopName}\n` +
    `ลูกค้า: ${customerName}\n\n` +
    `กรุณาเข้าระบบเพื่อตรวจสอบสลิปครับ/ค่ะ`,

  // แจ้ง admin เมื่อมีการจองใหม่
  adminNewBooking: (shopName, customerName, date, startTime) =>
    `🔔 [แจ้งเตือนระบบ] มีการจองใหม่\n\n` +
    `ร้าน: ${shopName}\n` +
    `ลูกค้า: ${customerName}\n` +
    `วันที่: ${formatDate(date)}\n` +
    `เวลา: ${formatTime(startTime)} น.`,

  // แจ้ง admin เมื่อมีสลิปรออนุมัติ
  adminSlipPending: (shopName, customerName) =>
    `📎 [แจ้งเตือนระบบ] มีสลิปรออนุมัติ\n\n` +
    `ร้าน: ${shopName}\n` +
    `ลูกค้า: ${customerName}\n\n` +
    `กรุณาเข้าระบบเพื่อตรวจสอบ`,
};

module.exports = { sendLineMessage, messages, formatDate, formatTime };
