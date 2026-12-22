// ===================================================
// รัน migration ที่ยังไม่เคยรัน: npm run migrate
// ===================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { connectionOptions } = require('./config');

async function migrate(connectionString) {
  const client = new Client(connectionOptions(connectionString));
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(7420)'); // กันรันพร้อมกันสองที่
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

    const dir = path.join(__dirname, 'migrations');
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await client.query(fs.readFileSync(path.join(dir, name), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      console.log('✅ migration:', name);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

module.exports = { migrate };

if (require.main === module) {
  migrate(process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL)
    .then(() => console.log('🏁 ฐานข้อมูลเป็นเวอร์ชันล่าสุด'))
    .catch((err) => { console.error('❌ migrate ไม่สำเร็จ:', err.message); process.exit(1); });
}
