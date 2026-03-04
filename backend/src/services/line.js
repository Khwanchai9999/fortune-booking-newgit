// ===================================================
// services/line.js
// ทำหน้าที่ส่งข้อความแจ้งเตือนผ่าน LINE
// ===================================================

const axios = require('axios');

// ฟังก์ชันส่งข้อความ LINE ให้ผู้ใช้คนหนึ่ง
// lineUserId = LINE User ID ของคนที่จะรับข้อความ
// message = ข้อความที่จะส่ง
const sendLineMessage = async (lineUserId, message) => {

  // ถ้าไม่มี LINE User ID ก็ส่งไม่ได้ ข้ามไปเลย
  if (!lineUserId) {
    console.log('⚠️ ไม่มี LINE User ID ข้ามการส่ง LINE');
    return;
  }

  try {
    // เรียก LINE Messaging API
    await axios.post(
      'https://api.line.me/v2/bot/message/push',
      {
        to: lineUserId,          // ส่งถึงใคร
        messages: [
          {
            type: 'text',        // ประเภทข้อความ (text ธรรมดา)
            text: message        // เนื้อหาข้อความ
          }
        ]
      },
      {
        headers: {
          // ใส่ token เพื่อยืนยันตัวตนกับ LINE
          'Authorization': `Bearer ${process.env.LINE_CHANNEL_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log('✅ ส่ง LINE สำเร็จ');
  } catch (err) {
    // ถ้าส่ง LINE ไม่ได้ ไม่ควร crash ทั้ง server
    // แค่ log error แล้วไปต่อ
    console.error('❌ ส่ง LINE ไม่สำเร็จ:', err.response?.data || err.message);
  }
};

// ฟังก์ชันสร้างข้อความแจ้งเตือนสำหรับสถานการณ์ต่างๆ
const messages = {
  // ข้อความเมื่อจองสำเร็จ
  bookingConfirmed: (shopName, date, startTime) =>
    `🔮 ยืนยันการจองแล้ว!\n\nร้าน: ${shopName}\nวันที่: ${date}\nเวลา: ${startTime}\n\nกรุณาชำระเงินเพื่อยืนยันการจอง`,

  // ข้อความเมื่อชำระเงินสำเร็จ
  paymentReceived: (shopName, date, startTime) =>
    `✅ ได้รับการชำระเงินแล้ว!\n\nร้าน: ${shopName}\nวันที่: ${date}\nเวลา: ${startTime}\n\nพบกันตามนัดหมายครับ/ค่ะ 🙏`,

  // ข้อความเมื่อยกเลิกการจอง
  bookingCanceled: (shopName, date, startTime) =>
    `❌ การจองถูกยกเลิก\n\nร้าน: ${shopName}\nวันที่: ${date}\nเวลา: ${startTime}`,

  // ข้อความแจ้งเตือนก่อนถึงนัด (1 วัน)
  reminder: (shopName, date, startTime) =>
    `⏰ แจ้งเตือน! พรุ่งนี้มีนัดหมาย\n\nร้าน: ${shopName}\nวันที่: ${date}\nเวลา: ${startTime}\n\nอย่าลืมนะครับ/ค่ะ 🔮`
};

module.exports = { sendLineMessage, messages };
