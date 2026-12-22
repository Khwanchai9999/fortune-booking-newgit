// ===================================================
// ย้ายข้อมูลจาก Supabase เดิม → Neon
//   node scripts/import-legacy.js                 อ่านจาก SUPABASE_DATABASE_URL
//   node scripts/import-legacy.js --backup <dir>  อ่านจากไฟล์สำรอง data.json
//   เพิ่ม --reset เพื่อล้างข้อมูล "ปลายทาง" แล้วนำเข้าใหม่
// ต้นทางถูกเปิดแบบอ่านอย่างเดียวเสมอ และจะ COMMIT เมื่อข้อมูลตรงกันทุกแถวเท่านั้น
// ===================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { Client } = require('pg');
const { connectionOptions } = require('../src/db/config');
const { migrate } = require('../src/db/migrate');

// เรียงตาม foreign key
const TABLES = ['users', 'shops', 'time_slots', 'bookings', 'payments', 'notifications', 'password_reset_tokens'];
const UNSAFE_PASSWORDS = ['admin1234'];
const asText = { getTypeParser: () => (v) => v };

async function readSource() {
  const i = process.argv.indexOf('--backup');
  if (i > -1) {
    const data = JSON.parse(fs.readFileSync(path.join(process.argv[i + 1], 'data.json'), 'utf8'));
    return { data, sequences: {} };
  }
  const url = process.env.SUPABASE_DATABASE_URL;
  if (!url) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_DATABASE_URL');
  // pooler ของ Supabase ใช้ใบรับรองของตัวเอง
  const source = new Client({ connectionString: url, ssl: { rejectUnauthorized: false }, types: asText });
  await source.connect();
  try {
    await source.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const data = {};
    for (const t of TABLES) data[t] = (await source.query(`SELECT * FROM public.${t} ORDER BY id`)).rows;
    const seq = await source.query("SELECT sequencename, last_value FROM pg_sequences WHERE schemaname = 'public'");
    await source.query('ROLLBACK');
    return { data, sequences: Object.fromEntries(seq.rows.map((r) => [r.sequencename, Number(r.last_value || 0)])) };
  } finally {
    await source.end();
  }
}

async function main() {
  const targetUrl = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
  if (/supabase\.(co|com)/.test(new URL(targetUrl).hostname)) throw new Error('ปลายทางเป็น Supabase เดิม หยุดการทำงาน');

  const { data, sequences } = await readSource();
  await migrate(targetUrl);

  const target = new Client({ ...connectionOptions(targetUrl), types: asText });
  await target.connect();
  try {
    await target.query('BEGIN');
    await target.query("SET LOCAL timezone = 'UTC'"); // เวลาเดิมบันทึกเป็น UTC
    const existing = (await target.query('SELECT COUNT(*) FROM users')).rows[0].count;
    if (Number(existing) > 0) {
      if (!process.argv.includes('--reset')) throw new Error('ปลายทางมีข้อมูลอยู่แล้ว (ใช้ --reset ถ้าต้องการนำเข้าใหม่)');
      await target.query(`TRUNCATE ${TABLES.join(', ')}, oauth_states, oauth_handoffs`);
    }

    await target.query('ALTER TABLE time_slots DISABLE TRIGGER time_slots_check');
    for (const t of TABLES) {
      for (const row of data[t]) {
        const cols = Object.keys(row);
        await target.query(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((_, n) => `$${n + 1}`).join(', ')})`,
          cols.map((c) => row[c])
        );
      }
      // ตั้ง sequence ต่อจากของเดิม ไม่ให้ ID เก่าถูกใช้ซ้ำ
      const max = data[t].reduce((m, r) => Math.max(m, Number(r.id)), 0);
      const next = Math.max(max, sequences[`${t}_id_seq`] || 0);
      if (next > 0) await target.query(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), $1)`, [next]);
    }
    await target.query('ALTER TABLE time_slots ENABLE TRIGGER time_slots_check');

    // เทียบข้อมูลทีละแถวทีละคอลัมน์ก่อนยืนยัน
    for (const t of TABLES) {
      const rows = (await target.query(`SELECT * FROM ${t} ORDER BY id`)).rows;
      const bad = rows.length !== data[t].length || rows.some((r, n) =>
        Object.keys(data[t][n]).some((c) => normalize(r[c]) !== normalize(data[t][n][c])));
      if (bad) throw new Error(`ข้อมูลตาราง ${t} ไม่ตรงกับต้นทาง`);
      console.log(`✅ ${t}: ต้นทาง ${data[t].length} = ปลายทาง ${rows.length}`);
    }

    // ปิดรหัสผ่านค่าเริ่มต้นบนระบบใหม่ (ตั้งใหม่ด้วย npm run set-password)
    for (const user of data.users) {
      for (const weak of UNSAFE_PASSWORDS) {
        if (await bcrypt.compare(weak, user.password)) {
          const random = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
          await target.query('UPDATE users SET password = $1, token_version = token_version + 1 WHERE id = $2', [random, user.id]);
          console.log(`🔒 ปิดรหัสผ่านค่าเริ่มต้นของผู้ใช้ id=${user.id}`);
        }
      }
    }
    await target.query('COMMIT');
    console.log('🏁 ย้ายข้อมูลเสร็จสมบูรณ์');
  } catch (err) {
    await target.query('ROLLBACK');
    throw err;
  } finally {
    await target.end();
  }
}

// timestamptz จะมี +00 ต่อท้าย ส่วนต้นทางไม่มี
function normalize(v) {
  return v == null ? null : String(v).replace(/\+00$/, '');
}

main().catch((err) => { console.error('❌', err.message); process.exit(1); });
