// ===================================================
// IP ของผู้ใช้จริง สำหรับ rate limit
// Render อยู่หลัง Cloudflare ถ้าใช้ req.ip ผู้ใช้ทุกคนจะถูกนับรวมกันตาม IP ของ Cloudflare
// CF-Connecting-IP ถูกเขียนทับโดย Cloudflare เสมอ ผู้ใช้จึงปลอมไม่ได้ (ต่างจาก X-Forwarded-For)
// ===================================================

const net = require('net');

module.exports = function clientKey(req) {
  const header = req.headers['cf-connecting-ip'];
  const ip = net.isIP(header) ? header : req.ip;
  if (net.isIP(ip) !== 6) return ip;
  // IPv6 หนึ่งบ้านได้ทั้งช่วง /64 จึงนับรวมเป็นคนเดียว
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return full.slice(0, 4).join(':');
};
