// ===================================================
// utils/date.js — ใช้เวลาประเทศไทยเสมอ ไม่ขึ้นกับ timezone ของเครื่องผู้ใช้
// ===================================================

export const TIME_ZONE = 'Asia/Bangkok';

// วันนี้ตามเวลาไทยในรูปแบบ YYYY-MM-DD (ใช้กับ input type="date")
export const todayBangkok = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
