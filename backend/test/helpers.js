// ===================================================
// เครื่องมือสำหรับทดสอบ: ฐาน fb_test + บริการภายนอกจำลอง + server จริง
// ข้อมูลทั้งหมดเป็นข้อมูลปลอม ไม่มีการส่งข้อความหรืออีเมลจริง
// ===================================================

const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');
const bcrypt = require('bcrypt');
const { Client } = require('pg');
const { connectionOptions } = require('../src/db/config');
const { migrate } = require('../src/db/migrate');

// อ่านเฉพาะ TEST_DATABASE_URL จาก .env ไม่โหลดกุญแจของบริการจริง
const DB_URL = require('dotenv').parse(fs.readFileSync(path.join(__dirname, '..', '.env'))).TEST_DATABASE_URL;
const PASSWORD = 'Test-Only-9x!';

async function resetDatabase() {
  if (!DB_URL || new URL(DB_URL).pathname !== '/fb_test') {
    throw new Error('TEST_DATABASE_URL ต้องชี้ไปฐานชื่อ fb_test เท่านั้น');
  }
  const db = new Client(connectionOptions(DB_URL));
  await db.connect();
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await migrate(DB_URL);
  await migrate(DB_URL); // ต้องรันซ้ำได้
  const hash = await bcrypt.hash(PASSWORD, 4);
  const users = [['admin', 'admin'], ['owner1', 'owner'], ['owner2', 'owner'], ['cust1', 'customer'], ['cust2', 'customer']];
  for (const [name, role] of users) {
    await db.query('INSERT INTO users (email, password, name, role) VALUES ($1, $2, $3, $4)', [`${name}@example.test`, hash, name, role]);
  }
  await db.query("INSERT INTO shops (owner_id, name, price, category, bank_account) VALUES (2, 'ร้านทดสอบ 1', 300, 'ไพ่ทาโรต์', '000-TEST'), (3, 'ร้านทดสอบ 2', 500, 'ฮวงจุ้ย', '111-TEST')");
  return db;
}

// จำลอง LINE, Brevo และ Cloudinary
async function startMock() {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      calls.push({ url: req.url, body, headers: req.headers });
      res.setHeader('Content-Type', 'application/json');
      if (req.url.startsWith('/slip-file/')) return res.end(req.url);
      if (req.url === '/oauth2/v2.1/token') {
        return res.end(JSON.stringify({ access_token: new URLSearchParams(body).get('code') }));
      }
      if (req.url === '/v2/profile') {
        const id = req.headers.authorization.replace('Bearer ', '');
        return res.end(JSON.stringify({ userId: `U-${id}`, displayName: `LINE ${id}` }));
      }
      res.end(JSON.stringify({ messageId: 'mock' }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { calls, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

function testEnv(mockUrl, extra = {}) {
  return {
    NODE_ENV: 'test',
    DATABASE_URL: DB_URL,
    JWT_SECRET: 'test-secret-only-for-automated-tests-0123456789',
    FRONTEND_URL: 'http://localhost:5173',
    CORS_ORIGINS: '',
    RATE_LIMIT_MAX: '100000',
    LINE_SEND_ENABLED: 'true', EMAIL_SEND_ENABLED: 'true', ENABLE_REMINDER_JOB: 'false', ENABLE_MOCK_CARD: 'false',
    LINE_API_BASE: mockUrl, BREVO_API_URL: `${mockUrl}/email`,
    LINE_CHANNEL_TOKEN: 'fake', LINE_LOGIN_CHANNEL_ID: 'fake-channel', LINE_LOGIN_CHANNEL_SECRET: 'fake',
    LINE_CALLBACK_URL: 'http://localhost:5000/api/auth/line/callback',
    CLOUDINARY_CLOUD_NAME: 'fake', CLOUDINARY_API_KEY: 'fake', CLOUDINARY_API_SECRET: 'fake',
    BREVO_API_KEY: 'fake', BREVO_FROM_EMAIL: 'noreply@example.test',
    ...extra,
  };
}

// รัน server จากโฟลเดอร์ว่าง เพื่อไม่ให้โหลด .env จริง
async function startServer(mockUrl, extra) {
  const port = 5600 + Math.floor(Math.random() * 300);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-test-'));
  const child = spawn(process.execPath, ['-r', path.join(__dirname, 'mock-cloudinary.js'), path.join(__dirname, '..', 'src', 'app.js')], {
    cwd, env: { ...process.env, ...testEnv(mockUrl, extra), PORT: String(port) },
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100 && child.exitCode === null; i++) { // หยุดรอถ้า server ปิดตัวเอง
    try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }

  async function api(method, url, { token, body, form, headers = {} } = {}) {
    const res = await fetch(base + url, {
      method, redirect: 'manual',
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }), ...headers },
      body: form || (body && JSON.stringify(body)),
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { }
    return { status: res.status, data, headers: res.headers };
  }

  return { api, base, getLog: () => log, stop: () => child.kill() };
}

module.exports = { resetDatabase, startMock, startServer, testEnv, PASSWORD };
