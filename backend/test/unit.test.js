// เทสต์ที่ไม่ใช้ฐานข้อมูล
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('rate limit: นับตามผู้ใช้จริงที่อยู่หลัง Cloudflare', () => {
  const clientKey = require('../src/utils/clientKey');
  const key = (cf, ip = '10.0.0.1') => clientKey({ headers: cf ? { 'cf-connecting-ip': cf } : {}, ip });
  assert.equal(key('203.0.113.5'), '203.0.113.5');
  assert.equal(key('2001:db8:1:2:aaaa::1'), key('2001:db8:1:2:bbbb::9'), 'IPv6 เครือข่ายเดียวกันนับรวม');
  assert.notEqual(key('2001:db8:1:2::1'), key('2001:db8:1:3::1'));
  assert.equal(key(null), '10.0.0.1');
  assert.equal(key('not-an-ip'), '10.0.0.1');
});

test('สลิป: อ่านได้เฉพาะที่อยู่ในโฟลเดอร์สลิปของเรา', () => {
  const { parseSlip, slipRef } = require('../src/services/slips');
  assert.deepEqual(parseSlip(slipRef('fortune-booking/slips/abc', 'png')), { publicId: 'fortune-booking/slips/abc', format: 'png', type: 'authenticated' });
  assert.equal(parseSlip('https://res.cloudinary.com/c/image/upload/v1/fortune-booking/slips/a.jpg').type, 'upload');
  for (const bad of [null, '', '/card-payment/****1234', 'cld-auth:fortune-booking/shops/a.png', 'cld-auth:fortune-booking/slips/../x.png',
    'https://evil.example/fortune-booking/slips/a.jpg', 'https://res.cloudinary.com/c/image/upload/v1/fortune-booking/shops/a.jpg']) {
    assert.equal(parseSlip(bad), null, String(bad));
  }
});
