// ===================================================
// ย้ายสลิปเดิมจากรูปสาธารณะเป็นแบบ authenticated (เปิดจาก URL ตรงๆ ไม่ได้อีก)
//   npm run secure-slips                       ดูจำนวนอย่างเดียว ไม่แก้อะไร
//   npm run secure-slips -- --apply            สำรองไฟล์ลง backups/ แล้วย้ายทีละใบ
//   npm run secure-slips -- --rollback <dir>   ย้อนกลับตาม manifest ที่สำรองไว้
// ไม่ลบรูปใดๆ และไม่พิมพ์ URL หรือข้อมูลลูกค้า
// ===================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const cloudinary = require('cloudinary').v2;
const pool = require('../src/db');
require('../src/middleware/upload'); // ตั้งค่า Cloudinary
const { slipRef, parseSlip, fetchSlip } = require('../src/services/slips');

const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const move = (publicId, from, to) =>
  cloudinary.uploader.rename(publicId, publicId, { type: from, to_type: to, invalidate: true });

async function listLegacy() {
  const rows = (await pool.query("SELECT id, slip_url FROM payments WHERE slip_url LIKE 'https://%' ORDER BY id")).rows;
  const items = rows.map((r) => ({ paymentId: r.id, url: r.slip_url, ...parseSlip(r.slip_url) }));
  const known = new Set(items.map((i) => i.publicId));
  // รูปในโฟลเดอร์สลิปที่ไม่มีในฐานข้อมูลแล้ว (เช่น สลิปที่ถูกปฏิเสธ) ก็ยังเปิดได้แบบสาธารณะ
  let cursor;
  do {
    const page = await cloudinary.api.resources({ type: 'upload', prefix: 'fortune-booking/slips/', max_results: 500, next_cursor: cursor });
    for (const r of page.resources) {
      if (!known.has(r.public_id)) items.push({ paymentId: null, url: r.secure_url, publicId: r.public_id, format: r.format, type: 'upload' });
    }
    cursor = page.next_cursor;
  } while (cursor);
  return items;
}

async function apply(items) {
  const dir = path.join(__dirname, '..', '..', 'backups', `slips-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`);
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const item of items) { // สำรองให้ครบทุกใบก่อนเริ่มย้าย
    // ดึงจาก URL เดิมเพื่อให้ได้ไบต์ต้นฉบับ (ลิงก์ดาวน์โหลดของ API อาจแปลงไฟล์ใหม่)
    const data = Buffer.from((await axios.get(item.url, { responseType: 'arraybuffer', timeout: 20000 })).data);
    const name = `${path.basename(item.publicId)}.${item.format}`;
    fs.writeFileSync(path.join(dir, name), data);
    files.push({ ...item, name, bytes: data.length, sha256: hash(data) });
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(files, null, 2));
  console.log(`💾 สำรอง ${files.length} ไฟล์ที่ ${dir}`);

  let done = 0;
  for (const item of files) {
    const ref = slipRef(item.publicId, item.format);
    const moved = await move(item.publicId, 'upload', 'authenticated');
    try {
      if (moved.bytes !== item.bytes || !(await fetchSlip(ref)).data.length) throw new Error('ไฟล์หลังย้ายไม่ตรงกับต้นฉบับ');
      if (item.paymentId) {
        const r = await pool.query('UPDATE payments SET slip_url = $1 WHERE id = $2 AND slip_url = $3', [ref, item.paymentId, item.url]);
        if (!r.rowCount) throw new Error('ข้อมูลการชำระเงินเปลี่ยนระหว่างย้าย');
      }
    } catch (err) {
      await move(item.publicId, 'authenticated', 'upload'); // คืนใบนี้ แล้วหยุด
      throw err;
    }
    done += 1;
  }
  console.log(`✅ ย้ายสำเร็จ ${done}/${files.length} ใบ`);
}

async function rollback(dir) {
  const files = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  let done = 0;
  for (const item of files) {
    try { await move(item.publicId, 'authenticated', 'upload'); }
    catch (err) { console.log('ข้าม 1 ใบ:', err.message || err.error?.message); continue; }
    if (item.paymentId) await pool.query('UPDATE payments SET slip_url = $1 WHERE id = $2 AND slip_url = $3', [item.url, item.paymentId, slipRef(item.publicId, item.format)]);
    done += 1;
  }
  console.log(`↩️  ย้อนกลับ ${done}/${files.length} ใบ`);
}

async function main() {
  const [flag, dir] = process.argv.slice(2);
  if (flag === '--rollback') return rollback(dir);
  const items = await listLegacy();
  const bad = items.filter((i) => !i.publicId).length;
  console.log(`สลิปที่ยังเป็นสาธารณะ: ${items.length} ใบ (ไม่มีในฐานข้อมูล ${items.filter((i) => !i.paymentId).length}, อ่านที่อยู่ไม่ได้ ${bad})`);
  if (bad) throw new Error('มีที่อยู่รูปแบบที่ไม่รู้จัก หยุดก่อน');
  if (flag === '--apply') await apply(items);
  else console.log('โหมดดูอย่างเดียว ใส่ --apply เพื่อย้ายจริง');
}

module.exports = { apply, rollback };

if (require.main === module) {
  main().catch((err) => { console.error('❌', err.message || err.error?.message); process.exitCode = 1; }).finally(() => pool.end());
}
