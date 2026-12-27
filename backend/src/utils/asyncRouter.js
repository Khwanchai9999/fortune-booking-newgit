// ===================================================
// Router ที่ส่ง error ของ async handler ไปให้ error handler กลาง
// Express 4 ไม่จับ promise ที่พัง เช่น ต่อฐานข้อมูลไม่ได้ ซึ่งทำให้ทั้ง server ล้ม
// ===================================================

const express = require('express');

const wrap = (fn) => (typeof fn !== 'function' || fn.length > 3 ? fn : (req, res, next) => {
  const result = fn(req, res, next);
  if (typeof result?.catch === 'function') result.catch(next);
});

module.exports = function asyncRouter() {
  const router = express.Router();
  for (const method of ['get', 'post', 'put', 'patch', 'delete', 'use']) {
    const original = router[method].bind(router);
    router[method] = (...args) => original(...args.map(wrap));
  }
  return router;
};
