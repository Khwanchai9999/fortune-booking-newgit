// ===================================================
// services/slips.js
// ที่อยู่ของสลิปในฐานข้อมูล (payments.slip_url) มี 2 แบบ
//   cld-auth:<public_id>.<format>   แบบใหม่ เปิดจาก URL ตรงๆ ไม่ได้
//   https://res.cloudinary.com/...  แบบเก่า ยังเป็นรูปสาธารณะจนกว่าจะรัน secure-slips
// ห้ามส่งค่านี้ออกไปกับ API ให้ส่งแค่ has_slip แล้วดูรูปผ่าน GET /api/payments/:id/slip
// ===================================================

const axios = require('axios');
const cloudinary = require('cloudinary').v2;

const PREFIX = 'cld-auth:';
const slipRef = (publicId, format) => `${PREFIX}${publicId}.${format}`;

function parseSlip(value) {
  if (typeof value !== 'string') return null;
  let match;
  if (value.startsWith(PREFIX)) {
    match = value.slice(PREFIX.length).match(/^(fortune-booking\/slips\/[\w-]+)\.(\w+)$/);
    return match && { publicId: match[1], format: match[2], type: 'authenticated' };
  }
  match = value.match(/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(?:v\d+\/)?(fortune-booking\/slips\/[\w-]+)\.(\w+)$/);
  return match && { publicId: match[1], format: match[2], type: 'upload' };
}

// SQL: มีไฟล์สลิปให้ดูไหม (บัตรจำลองเก็บ '/card-payment/...' ซึ่งไม่ใช่ไฟล์)
const sqlHasSlip = (p) => `(${p}.slip_url LIKE '${PREFIX}%' OR ${p}.slip_url LIKE 'https://%') AS has_slip`;

const CONTENT_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

// server ดึงไฟล์ด้วยลิงก์ที่เซ็นและหมดอายุใน 1 นาที ผู้ใช้จึงไม่เคยเห็น URL ของ Cloudinary
async function fetchSlip(value) {
  const slip = parseSlip(value);
  if (!slip || !CONTENT_TYPES[slip.format]) return null;
  const url = cloudinary.utils.private_download_url(slip.publicId, slip.format, {
    resource_type: 'image', type: slip.type, expires_at: Math.floor(Date.now() / 1000) + 60,
  });
  const file = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000, maxContentLength: 10 * 1024 * 1024 });
  return { data: Buffer.from(file.data), contentType: CONTENT_TYPES[slip.format], format: slip.format };
}

module.exports = { slipRef, parseSlip, sqlHasSlip, fetchSlip };
