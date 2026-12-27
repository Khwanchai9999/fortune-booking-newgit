// ===================================================
// ตรวจรูปแบบข้อมูลที่รับเข้ามา และแปลง error ของฐานข้อมูลเป็นคำตอบที่เหมาะสม
// ===================================================

const isId = (v) => /^[1-9]\d{0,8}$/.test(String(v));
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
const isHttpsUrl = (v) => typeof v === 'string' && /^https:\/\/[^\s"'()<>\\]+$/.test(v);
const isColor = (v) => /^#[0-9a-fA-F]{3,8}$/.test(v);

// วันเวลาของช่วงเวลาเป็นเวลาประเทศไทยเสมอ (UTC+7 ไม่มี DST)
const isPastBangkok = (date, time) => new Date(`${date}T${time.slice(0, 5)}:00+07:00`) <= new Date();

// ใช้ใน SQL: ช่วงเวลาที่ยังไม่ถึง ตามเวลาไทย (alias ของ time_slots ต้องส่งเข้ามา)
const sqlFutureSlot = (t) => `(${t}.date + ${t}.start_time) > (NOW() AT TIME ZONE 'Asia/Bangkok')`;

// ใช้ใน SQL: จำกัดรายการคิวไว้ 31 วันนับจากวันที่เลือก (ไม่ส่งวันที่ = วันนี้) กันโหลดคิวทั้งปีในครั้งเดียว
const sqlSlotWindow = (t, param) => {
  const from = `GREATEST(${param}::date, (NOW() AT TIME ZONE 'Asia/Bangkok')::date)`;
  return `${t}.date >= ${from} AND ${t}.date < ${from} + 31`;
};

function sendError(res, err, label) {
  if (err.message === 'slot_overlap') return res.status(409).json({ message: 'ช่วงเวลานี้ทับกับช่วงเวลาอื่นของร้าน' });
  if (err.message === 'slot_invalid_duration') return res.status(400).json({ message: 'เวลาสิ้นสุดไม่ถูกต้อง (ช่วงเวลาต้องไม่เกิน 12 ชั่วโมง)' });
  if (err.code === '23505') return res.status(409).json({ message: 'ข้อมูลนี้มีอยู่แล้ว' });
  if (['22001', '22003', '22007', '22P02', '23514'].includes(err.code)) return res.status(400).json({ message: 'ข้อมูลไม่ถูกต้อง' });
  console.error(label, err.message);
  res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
}

module.exports = { isId, isDate, isTime, isHttpsUrl, isColor, isPastBangkok, sqlFutureSlot, sqlSlotWindow, sendError };
