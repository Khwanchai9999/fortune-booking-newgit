// ===================================================
// routes/auth.js  ── อัปเดต: เพิ่ม LINE Login OAuth
// ===================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const axios  = require('axios');
const pool   = require('../db');
const authMiddleware = require('../middleware/auth');

const {
  LINE_LOGIN_CHANNEL_ID,
  LINE_LOGIN_CHANNEL_SECRET,
  LINE_CALLBACK_URL,
  FRONTEND_URL,
} = require('../config/line');

// ฟังก์ชันสร้าง JWT ใช้ร่วมกันทั้ง email-login และ LINE-login
function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// ===================================================
// POST /api/auth/register - สมัครสมาชิก
// ===================================================
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, role, phone } = req.body;
    if (!email || !password || !name)
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });

    const allowedRoles = ['customer', 'owner'];
    const userRole = allowedRoles.includes(role) ? role : 'customer';

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0)
      return res.status(400).json({ message: 'อีเมลนี้ถูกใช้งานแล้ว' });

    const hashedPassword = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (email, password, name, role, phone)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, role`,
      [email, hashedPassword, name, userRole, phone]
    );
    res.status(201).json({ message: 'สมัครสมาชิกสำเร็จ', user: result.rows[0] });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
});

// ===================================================
// POST /api/auth/login - ล็อกอินด้วย email/password
// ===================================================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: 'กรุณากรอกอีเมลและรหัสผ่าน' });

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });

    const token = generateToken(user);
    res.json({
      message: 'ล็อกอินสำเร็จ',
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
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
    const result = await pool.query(
      'SELECT id, email, name, role, phone, line_user_id, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'ไม่พบผู้ใช้' });
    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// PUT /api/auth/line - อัปเดต LINE User ID (manual)
// ===================================================
router.put('/line', authMiddleware, async (req, res) => {
  try {
    const { line_user_id } = req.body;
    await pool.query('UPDATE users SET line_user_id = $1 WHERE id = $2', [line_user_id, req.user.id]);
    res.json({ message: 'อัปเดต LINE ID สำเร็จ' });
  } catch (err) {
    console.error('Update LINE error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// LINE LOGIN OAUTH
// ===================================================

// ---------------------------------------------------
// STEP 1: GET /api/auth/line/login
// ผู้ใช้คลิก "Login with LINE" → redirect ไป LINE
// ---------------------------------------------------
router.get('/line/login', (req, res) => {
  if (!LINE_LOGIN_CHANNEL_ID)
    return res.status(500).json({ message: 'ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID' });

  const lineAuthURL =
    'https://access.line.me/oauth2/v2.1/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id:     LINE_LOGIN_CHANNEL_ID,
      redirect_uri:  LINE_CALLBACK_URL,
      state:         'fortune_' + Date.now(),
      scope:         'profile openid',
    }).toString();

  const ua = req.headers['user-agent'] || '';
  const isLineApp = ua.includes('Line/');

  // ถ้าเปิดจาก LINE in-app browser → แสดงหน้า HTML บอกให้เปิด browser ภายนอก
  if (isLineApp) {
    return res.send(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>เปิดใน Browser</title>
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            background: #f5f5f5;
            padding: 1.5rem;
          }
          .card {
            background: white;
            border-radius: 16px;
            padding: 2rem 1.5rem;
            max-width: 320px;
            width: 100%;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            text-align: center;
          }
          .icon { font-size: 3rem; margin-bottom: 1rem; }
          h2 { color: #333; margin-bottom: 0.75rem; font-size: 1.2rem; }
          p { color: #666; font-size: 0.9rem; line-height: 1.6; margin-bottom: 1.5rem; }
          .btn {
            display: block;
            padding: 0.85rem 1.5rem;
            background: #06C755;
            color: white;
            border-radius: 8px;
            text-decoration: none;
            font-weight: bold;
            font-size: 1rem;
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="icon">🌐</div>
          <h2>กรุณาเปิดใน Browser</h2>
          <p>การเข้าสู่ระบบด้วย LINE ไม่รองรับใน LINE app<br>กรุณากดปุ่มด้านล่างเพื่อเปิด browser ภายนอก</p>
          <a href="${lineAuthURL}" class="btn">เปิดใน Browser และเข้าสู่ระบบ</a>
        </div>
      </body>
      </html>
    `);
  }

  res.redirect(lineAuthURL);
});


// ---------------------------------------------------
// STEP 2: GET /api/auth/line/callback
// LINE redirect กลับพร้อม ?code=xxx
// แลก code → token → profile → user → JWT
// ---------------------------------------------------
router.get('/line/callback', async (req, res) => {
  const { code, error } = req.query;

  // ถ้า user กดยกเลิกใน LINE
  if (error || !code) {
    console.error('LINE callback error:', error);
    return res.redirect(`${FRONTEND_URL}/login?error=line_cancelled`);
  }

  try {
    // 2A: แลก code → access_token
    const tokenRes = await axios.post(
      'https://api.line.me/oauth2/v2.1/token',
      new URLSearchParams({
        grant_type:    'authorization_code',
        code,
        redirect_uri:  LINE_CALLBACK_URL,
        client_id:     LINE_LOGIN_CHANNEL_ID,
        client_secret: LINE_LOGIN_CHANNEL_SECRET,
      }).toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token } = tokenRes.data;

    // 2B: ดึง LINE Profile (userId, displayName, pictureUrl)
    const profileRes = await axios.get('https://api.line.me/v2/profile', {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    const { userId: lineUserId, displayName } = profileRes.data;

    // 2C: หา user จาก line_user_id
    let user;
    const found = await pool.query(
      'SELECT * FROM users WHERE line_user_id = $1',
      [lineUserId]
    );

    if (found.rows.length === 0) {
      // CASE 1: ยังไม่มีในระบบ → สร้างใหม่
      const fakeEmail  = `line_${lineUserId}@line.user`;
      const fakePwHash = await bcrypt.hash(Math.random().toString(36) + Date.now(), 10);

      const newRow = await pool.query(
        `INSERT INTO users (email, password, name, role, line_user_id)
         VALUES ($1, $2, $3, 'customer', $4)
         RETURNING id, email, name, role, line_user_id`,
        [fakeEmail, fakePwHash, displayName, lineUserId]
      );
      user = newRow.rows[0];
      console.log(`✅ LINE: สร้าง user ใหม่ → ${displayName} (${lineUserId})`);
    } else {
      // CASE 2: มีแล้ว → login ได้เลย
      user = found.rows[0];
      await pool.query('UPDATE users SET name = $1 WHERE id = $2', [displayName, user.id]);
      user.name = displayName;
      console.log(`✅ LINE: login สำเร็จ → ${displayName} (${lineUserId})`);
    }

    // 2D: สร้าง JWT แล้ว redirect กลับ frontend
    const jwtToken = generateToken(user);
    const userEncoded = encodeURIComponent(
      JSON.stringify({ id: user.id, email: user.email, name: user.name, role: user.role })
    );

    res.redirect(`${FRONTEND_URL}/line-callback?token=${jwtToken}&user=${userEncoded}`);

  } catch (err) {
    console.error('LINE callback error:', err.response?.data || err.message);
    res.redirect(`${FRONTEND_URL}/login?error=line_failed`);
  }
});


module.exports = router;