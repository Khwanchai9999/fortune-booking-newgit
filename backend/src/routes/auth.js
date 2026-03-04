// ===================================================
// routes/auth.js
// จัดการ API เกี่ยวกับการสมัครสมาชิก และล็อกอิน
//
// OWASP A02 - Cryptographic Failures: ใช้ bcrypt hash password
// OWASP A03 - Injection: ใช้ parameterized query ทุกครั้ง
// OWASP A07 - Auth Failures: ไม่บอก error ชัดเจนเกินไป
// ===================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const authMiddleware = require('../middleware/auth');

// ===================================================
// POST /api/auth/register - สมัครสมาชิก
// ===================================================
router.post('/register', async (req, res) => {
  try {
    // ดึงข้อมูลที่ user ส่งมา
    const { email, password, name, role, phone } = req.body;

    // ตรวจสอบว่าข้อมูลครบไหม
    if (!email || !password || !name) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
    }

    // ตรวจสอบ role ที่อนุญาต (ไม่ให้ใครสมัครเป็น admin เองได้)
    const allowedRoles = ['customer', 'owner'];
    const userRole = allowedRoles.includes(role) ? role : 'customer';

    // OWASP A03: ใช้ $1, $2 แทนการใส่ค่าตรงๆ ใน SQL (ป้องกัน SQL Injection)
    const existing = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    // ถ้ามีอีเมลนี้ในระบบแล้ว
    if (existing.rows.length > 0) {
      return res.status(400).json({ message: 'อีเมลนี้ถูกใช้งานแล้ว' });
    }

    // OWASP A02: เข้ารหัส password ด้วย bcrypt ก่อนเก็บลงฐานข้อมูล
    // 12 = ความแข็งแกร่งของการเข้ารหัส (ยิ่งสูงยิ่งปลอดภัย แต่ช้ากว่า)
    const hashedPassword = await bcrypt.hash(password, 12);

    // บันทึกลงฐานข้อมูล
    const result = await pool.query(
      `INSERT INTO users (email, password, name, role, phone)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, name, role`,
      [email, hashedPassword, name, userRole, phone]
    );

    res.status(201).json({
      message: 'สมัครสมาชิกสำเร็จ',
      user: result.rows[0]
    });

  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
});


// ===================================================
// POST /api/auth/login - ล็อกอิน
// ===================================================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'กรุณากรอกอีเมลและรหัสผ่าน' });
    }

    // หา user จากอีเมล
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    const user = result.rows[0];

    // OWASP A07: ถ้าไม่มี user หรือ password ผิด ให้ error เหมือนกัน
    // (ไม่บอกว่าอันไหนผิด เพื่อป้องกัน enumeration attack)
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    }

    // สร้าง JWT Token
    // Token เก็บข้อมูลพื้นฐานของ user และจะหมดอายุใน 7 วัน
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' } // หมดอายุใน 7 วัน
    );

    res.json({
      message: 'ล็อกอินสำเร็จ',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
});


// ===================================================
// GET /api/auth/me - ดึงข้อมูล user ที่ล็อกอินอยู่
// ===================================================
router.get('/me', authMiddleware, async (req, res) => {
  try {
    // req.user มาจาก authMiddleware
    const result = await pool.query(
      'SELECT id, email, name, role, phone, line_user_id, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบผู้ใช้' });
    }

    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PUT /api/auth/line - อัปเดต LINE User ID
// ===================================================
router.put('/line', authMiddleware, async (req, res) => {
  try {
    const { line_user_id } = req.body;

    await pool.query(
      'UPDATE users SET line_user_id = $1 WHERE id = $2',
      [line_user_id, req.user.id]
    );

    res.json({ message: 'อัปเดต LINE ID สำเร็จ' });
  } catch (err) {
    console.error('Update LINE error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;
