// ===================================================
// ตรวจข้อมูลร้านที่รับจากฟอร์ม (ใช้ทั้ง shops.js และ admin.js)
// คืนข้อความ error ถ้าไม่ผ่าน
// ===================================================

const { isHttpsUrl, isColor } = require('./validate');

const MAX_LENGTH = {
  name: 255, description: 5000, bank_name: 100, bank_account: 50, bank_account_name: 255,
  line_contact_url: 500, line_id: 100, contact_phone: 20, contact_note: 1000, welcome_text: 1000,
};

function checkShopInput(body) {
  for (const [field, value] of Object.entries(body)) {
    if (typeof value !== 'string' && value !== null) return 'ข้อมูลไม่ถูกต้อง';
    if (MAX_LENGTH[field] && value && value.length > MAX_LENGTH[field]) return 'ข้อมูลยาวเกินกำหนด';
  }
  const { price, line_contact_url, theme_primary, theme_bg_color, theme_bg_image, banner_url } = body;
  if (price && !(Number(price) >= 0 && Number(price) <= 99999999)) return 'ราคาไม่ถูกต้อง';
  if (line_contact_url && !isHttpsUrl(line_contact_url)) return 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://';
  // ค่าเหล่านี้ถูกนำไปใช้ใน CSS ของหน้าร้าน จึงรับเฉพาะรูปแบบที่ปลอดภัย
  if ([theme_primary, theme_bg_color].some((v) => v && !isColor(v))) return 'รูปแบบสีไม่ถูกต้อง';
  if ([theme_bg_image, banner_url].some((v) => v && !isHttpsUrl(v))) return 'ลิงก์รูปภาพต้องขึ้นต้นด้วย https://';
  return null;
}

module.exports = { checkShopInput };
