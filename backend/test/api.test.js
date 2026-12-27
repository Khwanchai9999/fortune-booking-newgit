const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { resetDatabase, startMock, startServer, testEnv, PASSWORD } = require('./helpers');

let db, mock, server, api, t = {};
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const day = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(Date.now() + offset * 86400000);
const slot = async (shopId, date, start, end, token = t.owner1) =>
  api('POST', '/api/slots', { token, body: { shop_id: shopId, date, start_time: start, end_time: end } });
const book = (slotId, token = t.cust1, shopId = 1) =>
  api('POST', '/api/bookings', { token, body: { shop_id: shopId, slot_id: slotId } });
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('test-image')]);
const file = (field, type = 'image/png', content = PNG) => {
  const form = new FormData();
  form.append(field, new Blob([content], { type }), 'x.png');
  return form;
};

before(async () => {
  db = await resetDatabase();
  mock = await startMock();
  server = await startServer(mock.url);
  api = server.api;
  for (const name of ['admin', 'owner1', 'owner2', 'cust1', 'cust2']) {
    const res = await api('POST', '/api/auth/login', { body: { email: `${name}@example.test`, password: PASSWORD } });
    assert.equal(res.status, 200, `login ${name}: ${JSON.stringify(res.data)}`);
    t[name] = res.data.token;
  }
});
after(async () => { server.stop(); mock.close(); await db.end(); });

test('auth: สมัคร, ล็อกอิน, ล็อกบัญชีเมื่อผิด 3 ครั้ง', async () => {
  const body = { email: 'new@example.test', password: PASSWORD, name: 'ใหม่', role: 'admin' };
  const reg = await api('POST', '/api/auth/register', { body });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'customer', 'สมัครเป็น admin เองไม่ได้');
  assert.equal((await api('POST', '/api/auth/register', { body })).status, 400);
  assert.equal((await api('POST', '/api/auth/register', { body: { ...body, email: 'x@line.user' } })).status, 400);
  const bad = { email: 'new@example.test', password: 'wrong' };
  assert.equal((await api('POST', '/api/auth/login', { body: bad })).status, 401);
  await api('POST', '/api/auth/login', { body: bad });
  assert.equal((await api('POST', '/api/auth/login', { body: bad })).status, 429);
});

test('auth: token ปลอม/ไม่มี/แบบเก่าใช้ไม่ได้', async () => {
  assert.equal((await api('GET', '/api/auth/me')).status, 401);
  const old = jwt.sign({ id: 1, role: 'admin' }, testEnv('').JWT_SECRET); // ไม่มี token_version
  assert.equal((await api('GET', '/api/admin/stats', { token: old })).status, 401);
  const forged = jwt.sign({ id: 4, role: 'admin', tv: 0 }, testEnv('').JWT_SECRET);
  assert.equal((await api('GET', '/api/admin/stats', { token: forged })).status, 403, 'สิทธิ์อ่านจากฐานข้อมูล');
});

test('authorization: ลูกค้าและเจ้าของร้านเข้าส่วน admin ไม่ได้', async () => {
  for (const token of [t.cust1, t.owner1]) {
    assert.equal((await api('GET', '/api/admin/users', { token })).status, 403);
  }
});

test('slots: สิทธิ์, เวลาในอดีต, ช่วงเวลาทับกัน, ข้ามเที่ยงคืน', async () => {
  assert.equal((await slot(1, day(2), '10:00', '11:00')).status, 201);
  assert.equal((await slot(1, day(2), '10:00', '11:00')).status, 409, 'ซ้ำ');
  assert.equal((await slot(1, day(2), '10:30', '11:30')).status, 409, 'ทับ');
  assert.equal((await slot(1, day(2), '11:00', '12:00')).status, 201, 'ต่อกันได้');
  assert.equal((await slot(1, day(3), '23:00', '01:00')).status, 201);
  assert.equal((await slot(1, day(4), '00:30', '02:00')).status, 409, 'ทับกับช่วงข้ามเที่ยงคืน');
  assert.equal((await slot(1, day(4), '09:00', '09:00')).status, 400);
  assert.equal((await slot(1, day(-1), '10:00', '11:00')).status, 400, 'อดีต');
  assert.equal((await slot(1, '2030-02-30', '10:00', '11:00')).status, 400);
  assert.equal((await slot(1, day(5), '10:00', '11:00', t.owner2)).status, 403, 'ร้านคนอื่น');
  const bulk = { slots: [{ shop_id: 1, date: day(5), start_time: '10:00', end_time: '11:00' }] };
  assert.equal((await api('POST', '/api/slots/bulk', { token: t.owner2, body: bulk })).status, 403, 'bulk ร้านคนอื่น');
  bulk.slots.push({ shop_id: 1, date: day(5), start_time: '10:30', end_time: '11:30' });
  const made = await api('POST', '/api/slots/bulk', { token: t.owner1, body: bulk });
  assert.equal(made.status, 201);
  assert.equal(made.data.slots.length, 1, 'ข้ามรายการที่ทับ');
});

test('slots: สร้างช่วงเวลาทับกันพร้อมกันได้สำเร็จรายการเดียว', async () => {
  const results = await Promise.all(['14:00', '14:10', '14:20', '14:30'].map((s) => slot(1, day(6), s, '15:30')));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
});

test('slots: รายการว่างไม่แสดงเวลาที่ผ่านแล้ว และ /all ใช้ได้เฉพาะเจ้าของ', async () => {
  await db.query("INSERT INTO time_slots (shop_id, date, start_time, end_time) VALUES (1, $1, '00:00', '00:30')", [day(0)]);
  const open = await api('GET', '/api/slots/1');
  assert.equal(open.status, 200);
  assert.ok(open.data.slots.every((s) => new Date(`${s.date}T${s.start_time}+07:00`) > new Date()));
  assert.match(open.data.slots[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await api('GET', '/api/slots/1?from=bad')).status, 400);
  assert.equal((await api('GET', '/api/admin/slots/1?from=bad', { token: t.admin })).status, 400);
  // คิวไกลเกิน 31 วันไม่อยู่ในรายการแรก แต่เห็นเมื่อเลือกวัน และจากการค้นตามวันตรงๆ
  const far = await api('POST', '/api/slots', { token: t.owner1, body: { shop_id: 1, date: day(200), start_time: '10:00', end_time: '11:00' } });
  assert.equal(far.status, 201);
  const seesFar = async (path, token) => (await api('GET', path, { token })).data.slots.some((s) => s.id === far.data.slot.id);
  for (const [path, token] of [['/api/slots/1'], ['/api/admin/slots/1', t.admin]]) {
    assert.equal(await seesFar(path, token), false);
    assert.equal(await seesFar(`${path}?from=${day(190)}`, token), true);
  }
  assert.equal(await seesFar(`/api/slots/1?date=${day(200)}`), true);
  assert.equal((await api('GET', '/api/slots/1/all', { token: t.owner1 })).status, 200);
  assert.equal((await api('GET', '/api/slots/1/all', { token: t.admin })).status, 200);
  assert.equal((await api('GET', '/api/slots/1/all', { token: t.owner2 })).status, 403);
  assert.equal((await api('GET', '/api/slots/1/all')).status, 401);
});

test('booking: จองพร้อมกัน 2 คน x 5 ครั้ง สำเร็จรายการเดียว', async () => {
  const id = (await slot(1, day(10), '10:00', '11:00')).data.slot.id;
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => book(id, i % 2 ? t.cust1 : t.cust2)));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 9);
  const n = await db.query("SELECT COUNT(*)::int n FROM bookings WHERE slot_id = $1 AND status <> 'canceled'", [id]);
  assert.equal(n.rows[0].n, 1);
});

test('booking: จองเวลาที่ผ่านไปแล้วไม่ได้', async () => {
  const past = await db.query("INSERT INTO time_slots (shop_id, date, start_time, end_time) VALUES (1, $1, '10:00', '11:00') RETURNING id", [day(-2)]);
  assert.equal((await book(past.rows[0].id)).status, 400);
});

test('booking: ยกเลิกเป็นสถานะสิ้นสุด และคืนเวลาให้จองใหม่', async () => {
  const id = (await slot(1, day(11), '10:00', '11:00')).data.slot.id;
  const b = (await book(id)).data.booking.id;
  assert.equal((await api('PATCH', `/api/bookings/${b}/status`, { token: t.cust2, body: { status: 'canceled' } })).status, 403);
  assert.equal((await api('PATCH', `/api/bookings/${b}/status`, { token: t.owner2, body: { status: 'confirmed' } })).status, 403);
  assert.equal((await api('PATCH', `/api/bookings/${b}/status`, { token: t.cust1, body: { status: 'canceled' } })).status, 200);
  assert.equal((await book(id, t.cust2)).status, 201);
  assert.equal((await api('PATCH', `/api/bookings/${b}/status`, { token: t.admin, body: { status: 'confirmed' } })).status, 400);
  const my = await api('GET', '/api/bookings/my', { token: t.cust2 });
  assert.ok(my.data.bookings.length > 0);
  assert.equal((await api('GET', '/api/bookings/shop/1', { token: t.owner2 })).status, 403);
  assert.equal((await api('GET', '/api/bookings/shop/1', { token: t.owner1 })).status, 200);
});

test('booking: เลื่อนนัดรีเซ็ตการแจ้งเตือน และแจ้งเตือนถูกส่งครั้งเดียว', async () => {
  const a = (await slot(1, day(12), '10:00', '11:00')).data.slot.id;
  const c = (await slot(1, day(13), '10:00', '11:00')).data.slot.id;
  const b = (await book(a)).data.booking.id;
  await db.query('UPDATE bookings SET customer_reminder_sent = true, owner_reminder_sent = true, arrival_notification_sent = true WHERE id = $1', [b]);
  assert.equal((await api('PATCH', `/api/bookings/${b}/reschedule`, { token: t.cust2, body: { new_slot_id: c } })).status, 403);
  assert.equal((await api('PATCH', `/api/bookings/${b}/reschedule`, { token: t.cust1, body: { new_slot_id: c } })).status, 200);
  const row = (await db.query('SELECT * FROM bookings WHERE id = $1', [b])).rows[0];
  assert.deepEqual([row.customer_reminder_sent, row.owner_reminder_sent, row.arrival_notification_sent], [false, false, false]);
  const slots = (await db.query('SELECT id, is_booked FROM time_slots WHERE id = ANY($1) ORDER BY id', [[a, c]])).rows;
  assert.deepEqual(slots.map((s) => s.is_booked), [false, true]);
});

test('payment: บัตรจำลองปิดอยู่ และลูกค้ายืนยันการจ่ายเองไม่ได้', async () => {
  const id = (await slot(1, day(14), '10:00', '11:00')).data.slot.id;
  const booked = await book(id);
  assert.equal(booked.data.bank.bank_account, '000-TEST', 'ลูกค้าได้เลขบัญชีหลังจอง');
  t.payBooking = booked.data.booking.id;
  const card = { card_number: '4242424242424242', card_name: 'T', expiry: '12/30', cvv: '123' };
  assert.equal((await api('POST', `/api/payments/${t.payBooking}/card`, { token: t.cust1, body: card })).status, 403);
  t.payId = (await db.query('SELECT id FROM payments WHERE booking_id = $1', [t.payBooking])).rows[0].id;
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/status`, { token: t.owner1, body: { status: 'paid' } })).status, 400);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/approve`, { token: t.owner1 })).status, 400, 'ยังไม่มีสลิป');
});

test('payment: แนบสลิป → ปฏิเสธ → แนบใหม่ → อนุมัติ พร้อมตรวจสิทธิ์', async () => {
  const upload = (token) => api('POST', `/api/payments/${t.payBooking}/slip`, { token, form: file('slip') });
  const uploads = () => (server.getLog().match(/MOCK_UPLOAD/g) || []).length;
  const before = uploads();
  assert.equal((await upload(t.cust2)).status, 403);
  assert.equal(uploads(), before, 'ไม่อัปโหลดไฟล์ก่อนตรวจสิทธิ์');
  assert.equal((await api('POST', `/api/payments/${t.payBooking}/slip`, { token: t.cust1, form: file('slip', 'text/html') })).status, 400);
  const fake = await api('POST', `/api/payments/${t.payBooking}/slip`, { token: t.cust1, form: file('slip', 'image/png', Buffer.from('<script>alert(1)</script>')) });
  assert.equal(fake.status, 400, 'ไฟล์ปลอมนามสกุล');
  const big = await api('POST', `/api/payments/${t.payBooking}/slip`, { token: t.cust1, form: file('slip', 'image/png', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])) });
  assert.equal(big.status, 400, 'เกิน 5MB');
  assert.equal(uploads(), before, 'ไฟล์ที่ไม่ผ่านต้องไม่ถูกอัปโหลด');
  assert.equal((await upload(t.cust1)).status, 200);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/approve`, { token: t.owner2 })).status, 403);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/reject`, { token: t.owner2, body: {} })).status, 403);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/status`, { token: t.owner2, body: { status: 'failed' } })).status, 403);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/reject`, { token: t.owner1, body: { reason: 'ไม่ชัด' } })).status, 200);
  assert.equal((await upload(t.cust1)).status, 200);
  assert.equal((await api('PATCH', `/api/payments/${t.payId}/approve`, { token: t.owner1 })).status, 200);
  assert.equal((await upload(t.cust1)).status, 400, 'จ่ายแล้วส่งสลิปซ้ำไม่ได้');
  // สลิปดูได้เฉพาะลูกค้าที่จ่าย เจ้าของร้านนั้น และแอดมิน
  const slip = (token) => api('GET', `/api/payments/${t.payId}/slip`, { token });
  for (const who of ['cust1', 'owner1', 'admin']) {
    const res = await slip(t[who]);
    assert.equal(res.status, 200, who);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(res.data, /^\/slip-file\/authenticated\/fortune-booking\/slips\//);
  }
  for (const who of ['cust2', 'owner2']) assert.equal((await slip(t[who])).status, 404, who);
  assert.equal((await slip()).status, 401);
  assert.match(server.getLog(), /MOCK_UPLOAD fortune-booking\/slips authenticated/);
  // ไม่มี API ไหนส่งที่อยู่ไฟล์สลิปออกมา
  for (const [url, who] of [['/api/bookings/my', 'cust1'], ['/api/bookings/shop/1', 'owner1'], ['/api/admin/bookings', 'admin'],
    ['/api/admin/payments', 'admin'], [`/api/payments/booking/${t.payBooking}`, 'cust1']]) {
    const res = await api('GET', url, { token: t[who] });
    assert.equal(res.status, 200, url);
    const text = JSON.stringify(res.data);
    assert.ok(text.includes('"has_slip":true') && !text.includes('slip_url') && !text.includes('cld-auth'), url);
  }
  // สลิปเดิม (URL สาธารณะ) ดูผ่าน API ได้ระหว่างรอย้าย ส่วน URL โดเมนอื่นต้องไม่ถูกดึง
  const setUrl = (v) => db.query('UPDATE payments SET slip_url = $1 WHERE id = $2', [v, t.payId]);
  await setUrl('https://res.cloudinary.com/demo/image/upload/v1/fortune-booking/slips/old1.jpg');
  assert.match((await slip(t.cust1)).data, /slip-file\/upload\/fortune-booking\/slips\/old1\.jpg/);
  await setUrl('https://evil.example/fortune-booking/slips/x.jpg');
  assert.equal((await slip(t.cust1)).status, 404);

  const view = await api('GET', `/api/payments/booking/${t.payBooking}`, { token: t.cust1 });
  assert.equal(view.data.payment.status, 'paid');
  assert.equal((await api('GET', `/api/payments/booking/${t.payBooking}`, { token: t.cust2 })).status, 403);
  const status = (await db.query('SELECT status FROM bookings WHERE id = $1', [t.payBooking])).rows[0].status;
  assert.equal(status, 'confirmed');
});

test('shops: สร้าง/แก้, ข้ามร้านไม่ได้, ข้อมูลธนาคารไม่อยู่ในรายการสาธารณะ', async () => {
  const fields = { name: 'ร้านแอดมิน', category: 'ดูลายมือ', price: '100', line_contact_url: 'https://line.me/x', line_id: 'x', contact_phone: '000', contact_note: 'x' };
  const form = () => { const f = file('image'); for (const [k, v] of Object.entries(fields)) f.append(k, v); return f; };
  assert.equal((await api('POST', '/api/shops', { token: t.admin, form: form() })).status, 201);
  assert.equal((await api('PUT', '/api/shops/1', { token: t.owner2, form: form() })).status, 403);
  const edit = new FormData(); edit.append('theme_bg_image', 'x);}body{display:none');
  assert.equal((await api('PUT', '/api/shops/1', { token: t.owner1, form: edit })).status, 400);
  const ok = new FormData(); ok.append('welcome_text', 'ยินดีต้อนรับ');
  assert.equal((await api('PUT', '/api/shops/1', { token: t.owner1, form: ok })).status, 200);
  const list = await api('GET', '/api/shops');
  assert.ok(list.data.shops.length >= 3);
  assert.ok(list.data.shops.every((s) => !('bank_account' in s)));
  assert.ok(!('bank_account' in (await api('GET', '/api/shops/1')).data.shop), 'หน้าร้านสาธารณะไม่มีเลขบัญชี');
  assert.equal((await api('GET', "/api/shops/1%20OR%201=1")).status, 404);
  assert.equal((await api('GET', "/api/shops?category=' OR '1'='1")).data.shops.length, 0);
});

test('notifications: เห็นและแก้ได้เฉพาะของตัวเอง', async () => {
  const mine = await api('GET', '/api/notifications', { token: t.cust1 });
  assert.ok(mine.data.notifications.length > 0);
  const id = mine.data.notifications[0].id;
  await db.query('UPDATE notifications SET is_read = false WHERE id = $1', [id]);
  await api('PATCH', `/api/notifications/${id}/read`, { token: t.cust2 });
  assert.equal((await db.query('SELECT is_read FROM notifications WHERE id = $1', [id])).rows[0].is_read, false);
  assert.equal((await api('PATCH', '/api/notifications/read-all', { token: t.cust1 })).status, 200);
});

test('admin: สถิติ/แก้ผู้ใช้ และการลบไม่ทำให้ประวัติหาย', async () => {
  for (const url of ['stats', 'users', 'shops', 'bookings', 'payments', 'slots/1']) {
    assert.equal((await api('GET', `/api/admin/${url}`, { token: t.admin })).status, 200, url);
  }
  assert.equal((await api('PUT', '/api/admin/users/5', { token: t.admin, body: { name: 'แก้ชื่อ' } })).status, 200);
  assert.equal((await api('PUT', '/api/admin/users/5', { token: t.admin, body: { email: 'cust1@example.test' } })).status, 409);
  assert.equal((await api('DELETE', '/api/admin/users/4', { token: t.admin })).status, 409, 'มีนัดค้าง');
  assert.equal((await api('DELETE', '/api/admin/shops/1', { token: t.admin })).status, 409, 'มีนัดค้าง');
  const total = async () => (await db.query('SELECT COUNT(*)::int n FROM bookings')).rows[0].n;
  const count = await total();
  await db.query("UPDATE bookings SET status = 'canceled'");
  await db.query('UPDATE time_slots SET is_booked = false');
  assert.equal((await api('DELETE', '/api/admin/users/4', { token: t.admin })).status, 200);
  assert.equal((await api('GET', '/api/auth/me', { token: t.cust1 })).status, 401, 'token ของบัญชีที่ลบใช้ไม่ได้');
  assert.equal((await api('DELETE', '/api/admin/shops/1', { token: t.admin })).status, 200);
  assert.equal(await total(), count, 'ประวัติการจองยังครบ');
  assert.equal((await api('GET', '/api/shops/1')).status, 404);
  const temp = (await api('POST', '/api/auth/register', { body: { email: 'temp@example.test', password: PASSWORD, name: 't' } })).data.user.id;
  assert.equal((await api('DELETE', `/api/admin/users/${temp}`, { token: t.admin })).status, 200);
  assert.equal((await db.query('SELECT 1 FROM users WHERE id = $1', [temp])).rowCount, 0, 'ไม่มีประวัติ ลบจริง');
});

test('LINE: เชื่อมบัญชีต้องยืนยันด้วยบัญชีที่เริ่ม และ state ใช้ครั้งเดียว', async () => {
  const attack = await api('GET', '/api/auth/line/callback?code=attacker&state=link_1_123');
  assert.match(attack.headers.get('location'), /error=line_failed/);
  const start = await api('POST', '/api/auth/line/link/start', { token: t.owner2 });
  const state = new URL(start.data.url).searchParams.get('state');
  const cb = await api('GET', `/api/auth/line/callback?code=own2&state=${state}`);
  const location = new URL(cb.headers.get('location'));
  assert.ok(!location.search.includes('token='));
  const code = location.searchParams.get('link_code');
  assert.match((await api('GET', `/api/auth/line/callback?code=own2&state=${state}`)).headers.get('location'), /line_failed/);
  assert.equal((await api('POST', '/api/auth/line/link/confirm', { token: t.admin, body: { code } })).status, 400);
  assert.equal((await api('POST', '/api/auth/line/link/confirm', { token: t.owner2, body: { code } })).status, 200);
  assert.equal((await api('POST', '/api/auth/line/link/confirm', { token: t.owner2, body: { code } })).status, 400);
  assert.equal((await api('PUT', '/api/auth/line', { token: t.cust2, body: { line_user_id: 'U-own2' } })).status, 400);
  assert.equal((await api('PUT', '/api/auth/line', { token: t.owner2, body: { line_user_id: null } })).status, 200);
});

test('LINE: ล็อกอินต้องมี verifier ของเบราว์เซอร์ที่เริ่ม และ state หมดอายุได้', async () => {
  const verifier = 'v'.repeat(64);
  const begin = async () => {
    const res = await api('GET', `/api/auth/line/login?challenge=${sha(verifier)}`);
    return new URL(res.headers.get('location')).searchParams.get('state');
  };
  const expired = await begin();
  await db.query("UPDATE oauth_states SET expires_at = NOW() - INTERVAL '1 minute'");
  assert.match((await api('GET', `/api/auth/line/callback?code=c&state=${expired}`)).headers.get('location'), /line_failed/);
  const cb = await api('GET', `/api/auth/line/callback?code=fresh&state=${await begin()}`);
  const code = new URL(cb.headers.get('location')).searchParams.get('code');
  assert.equal((await api('POST', '/api/auth/line/exchange', { body: { code, verifier: 'x'.repeat(64) } })).status, 400);
  const ok = await api('POST', '/api/auth/line/exchange', { body: { code, verifier } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'customer');
  assert.equal((await api('POST', '/api/auth/line/exchange', { body: { code, verifier } })).status, 400, 'ใช้ซ้ำไม่ได้');
  assert.equal((await api('PUT', '/api/auth/line', { token: ok.data.token, body: { line_user_id: null } })).status, 400, 'บัญชีที่มีแต่ LINE ยกเลิกการเชื่อมไม่ได้');
  const inApp = await api('GET', '/api/auth/line/login', { headers: { 'User-Agent': 'Line/14.0' } });
  assert.match(inApp.data, /openExternalBrowser=1/);
});

test('password reset: เก็บเฉพาะ hash, ใช้ครั้งเดียว, จำกัด 3 ครั้ง/ชั่วโมง, token เดิมถูกยกเลิก', async () => {
  const ask = () => api('POST', '/api/auth/forgot-password', { body: { email: 'owner1@example.test' } });
  const sent = () => mock.calls.filter((c) => c.url === '/email');
  assert.equal((await ask()).status, 200);
  const raw = sent().at(-1).body.match(/token=([0-9a-f]{64})/)[1];
  assert.equal((await db.query('SELECT 1 FROM password_reset_tokens WHERE token = $1', [raw])).rowCount, 0);
  const body = { token: raw, password: 'Another-Test-7y!' };
  assert.equal((await api('POST', '/api/auth/reset-password', { body })).status, 200);
  assert.equal((await api('POST', '/api/auth/reset-password', { body })).status, 400);
  assert.equal((await api('GET', '/api/auth/me', { token: t.owner1 })).status, 401);
  await ask(); await ask(); const n = sent().length; await ask();
  assert.equal(sent().length, n);
});

test('reminder: ส่งครั้งเดียว และไม่ส่งย้อนหลัง', async () => {
  Object.assign(process.env, testEnv(mock.url));
  const reminders = require('../src/services/reminder');
  const pool = require('../src/db');
  const now = new Date(Date.now() + 30 * 60000);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }).format(now);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now);
  await db.query("UPDATE users SET line_user_id = 'U-remind' WHERE id = 5");
  const make = async (d, tm) => {
    const s = await db.query('INSERT INTO time_slots (shop_id, date, start_time, end_time) VALUES (2, $1, $2, $2::time + INTERVAL \'10 minutes\') RETURNING id', [d, tm]);
    await db.query("INSERT INTO bookings (customer_id, shop_id, slot_id, status) VALUES (5, 2, $1, 'confirmed')", [s.rows[0].id]);
  };
  await make(date, time);
  await make(day(-3), '10:00'); // นัดเก่าจากข้อมูลที่ย้ายมา
  const pushes = () => mock.calls.filter((c) => c.url === '/v2/bot/message/push' && c.body.includes('U-remind')).length;
  const run = async () => { await reminders.sendCustomerReminders(); await reminders.sendArrivalNotifications(); };
  // สอง server ทำงานพร้อมกัน (เช่นช่วง redeploy) ต้องส่งครั้งเดียว
  await Promise.all([run(), run(), run()]);
  assert.equal(pushes(), 1);
  await run();
  assert.equal(pushes(), 1);

  // งานตามรอบ: ไม่อ่านฐานข้อมูลจนกว่าจะถึงเวลา หรือมีข้อมูลเปลี่ยน
  const start = Date.now();
  reminders.wakeReminders();
  assert.equal(await reminders.runDueReminders(start), true);
  assert.equal(await reminders.runDueReminders(start + 60000), false);
  reminders.wakeReminders();
  assert.equal(await reminders.runDueReminders(start + 60000), true);
  assert.equal(await reminders.runDueReminders(start + 62 * 60000), true);
  await pool.end();
});

test('server ไม่เริ่มถ้า JWT_SECRET อ่อน และ CORS จำกัดโดเมน', async () => {
  const res = await api('GET', '/', { headers: { Origin: 'https://evil.example' } });
  assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
  assert.notEqual(res.headers.get('access-control-allow-origin'), 'https://evil.example');
  const weak = await startServer(mock.url, { JWT_SECRET: 'short' });
  assert.match(weak.getLog(), /JWT_SECRET/);
  weak.stop();
});

test('server: healthz, JSON เสียไม่หลุดเนื้อหา, ฐานข้อมูลล่มแล้ว server ไม่ล้ม', async () => {
  assert.equal((await api('GET', '/healthz')).status, 200);
  const bad = await fetch(`${server.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"password":"hunter2-secret"' });
  assert.equal(bad.status, 400);
  assert.ok(!server.getLog().includes('hunter2-secret'));

  const down = await startServer(mock.url, { DATABASE_URL: 'postgresql://x:x@127.0.0.1:1/none' });
  const token = jwt.sign({ id: 1, tv: 0 }, testEnv('').JWT_SECRET);
  assert.equal((await down.api('GET', '/api/shops')).status, 500);
  assert.equal((await down.api('GET', '/api/auth/me', { token })).status, 500);
  assert.equal((await down.api('GET', '/healthz')).status, 200, 'ยังทำงานอยู่');
  down.stop();
});
