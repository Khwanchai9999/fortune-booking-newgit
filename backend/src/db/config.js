// ===================================================
// ตั้งค่าการเชื่อมต่อ PostgreSQL (Neon) ใช้ร่วมกันทั้ง server และ scripts
// ===================================================

const { types } = require('pg');

// คืนค่า DATE เป็นข้อความ 'YYYY-MM-DD' ตรงๆ ไม่ให้ถูกเลื่อนวันตาม timezone ของเครื่อง
types.setTypeParser(1082, (v) => v);

function connectionOptions(connectionString) {
  if (!connectionString) throw new Error('ยังไม่ได้ตั้งค่า DATABASE_URL');
  const url = new URL(connectionString);
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
  url.searchParams.delete('sslmode');
  url.searchParams.delete('channel_binding');
  return {
    connectionString: url.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: true }, // ตรวจใบรับรองของ Neon เสมอ
  };
}

module.exports = { connectionOptions };
