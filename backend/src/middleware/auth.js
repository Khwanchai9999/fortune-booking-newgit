// ===================================================
// middleware/auth.js
// ทำหน้าที่ตรวจสอบว่าผู้ใช้ล็อกอินแล้วหรือยัง
// เปรียบเหมือน "ยาม" ที่คอยตรวจบัตรก่อนเข้าอาคาร
//
// OWASP A07 - Identification and Authentication Failures
// ป้องกันโดย: ตรวจ JWT Token ทุก request
// ===================================================

const jwt = require('jsonwebtoken');
const pool = require('../db');

const authMiddleware = async (req, res, next) => {

  // format ของ header: "Authorization: Bearer <token>"
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'กรุณาล็อกอินก่อน' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ message: 'Token ไม่ถูกต้องหรือหมดอายุ' });
  }

  try {
    // อ่านสิทธิ์จากฐานข้อมูลเสมอ บัญชีที่ถูกลบหรือเปลี่ยนรหัสแล้วใช้ token เดิมไม่ได้
    const result = await pool.query(
      'SELECT id, email, name, role, token_version FROM users WHERE id = $1 AND deleted_at IS NULL',
      [decoded.id]
    );
    const user = result.rows[0];
    if (!user || user.token_version !== decoded.tv) {
      return res.status(401).json({ message: 'Token ไม่ถูกต้องหรือหมดอายุ' });
    }
    req.user = user; // มี id, role, name, email
    next();
  } catch (err) {
    console.error('Auth error:', err.message);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
};

module.exports = authMiddleware;
