// ===================================================
// routes/auth.js  ── Brevo API + OWASP password policy
// ===================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const axios  = require('axios');
const crypto = require('crypto');
const pool   = require('../db');
const authMiddleware = require('../middleware/auth');
const { validatePassword } = require('../utils/passwordPolicy');

const {
  LINE_LOGIN_CHANNEL_ID,
  LINE_LOGIN_CHANNEL_SECRET,
  LINE_CALLBACK_URL,
  FRONTEND_URL,
} = require('../config/line');

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// ===================================================
// POST /api/auth/register
// ===================================================
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, role, phone } = req.body;
    if (!email || !password || !name)
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });

    const { valid, errors } = validatePassword(password);
    if (!valid)
      return res.status(400).json({ message: errors[0], errors });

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
// POST /api/auth/login  ── พร้อม rate limiting (3 ครั้ง → ล็อค 5 นาที)
// ===================================================
const MAX_ATTEMPTS  = 3;
const LOCKOUT_MS    = 5 * 60 * 1000; // 5 นาที

// เก็บ attempt ใน memory (key = email หรือ ip)
// สำหรับ production ควรใช้ Redis แทน
const loginAttempts = new Map(); // key: email → { count, lockedUntil }

function getAttemptRecord(email) {
  if (!loginAttempts.has(email)) {
    loginAttempts.set(email, { count: 0, lockedUntil: null });
  }
  return loginAttempts.get(email);
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: 'กรุณากรอกอีเมลและรหัสผ่าน' });

    const record = getAttemptRecord(email.toLowerCase());
    const now = Date.now();

    // ตรวจสอบว่าถูกล็อคอยู่ไหม
    if (record.lockedUntil && now < record.lockedUntil) {
      const remainingMs  = record.lockedUntil - now;
      const remainingSec = Math.ceil(remainingMs / 1000);
      const remainingMin = Math.ceil(remainingSec / 60);
      return res.status(429).json({
        message: `บัญชีถูกล็อคชั่วคราว กรุณารออีก ${remainingMin} นาที`,
        lockedUntil: record.lockedUntil,
        remainingSeconds: remainingSec,
      });
    }

    // รีเซ็ตถ้าหมดเวลาล็อคแล้ว
    if (record.lockedUntil && now >= record.lockedUntil) {
      record.count      = 0;
      record.lockedUntil = null;
    }

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    const isValid = user && (await bcrypt.compare(password, user.password));

    if (!isValid) {
      record.count += 1;
      const attemptsLeft = MAX_ATTEMPTS - record.count;

      if (record.count >= MAX_ATTEMPTS) {
        record.lockedUntil = now + LOCKOUT_MS;
        return res.status(429).json({
          message: 'กรอกผิดเกิน 3 ครั้ง บัญชีถูกล็อค 5 นาที',
          lockedUntil: record.lockedUntil,
          remainingSeconds: Math.ceil(LOCKOUT_MS / 1000),
        });
      }

      return res.status(401).json({
        message: `อีเมลหรือรหัสผ่านไม่ถูกต้อง (เหลืออีก ${attemptsLeft} ครั้ง)`,
        attemptsLeft,
      });
    }

    // ล็อกอินสำเร็จ → รีเซ็ต attempt
    record.count      = 0;
    record.lockedUntil = null;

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
// GET /api/auth/me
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
// PUT /api/auth/line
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
// POST /api/auth/forgot-password
// ===================================================
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email)
    return res.status(400).json({ message: 'กรุณากรอกอีเมล' });

  const successMsg = { message: 'หากอีเมลนี้มีในระบบ คุณจะได้รับอีเมลภายในไม่กี่นาที' };

  try {
    const result = await pool.query('SELECT id, name FROM users WHERE email = $1', [email]);
    if (!result.rows[0]) return res.json(successMsg);

    const user = result.rows[0];
    if (email.endsWith('@line.user')) return res.json(successMsg);

    // Rate limit: ไม่เกิน 3 ครั้ง/ชั่วโมง
    const recentTokens = await pool.query(
      `SELECT COUNT(*) FROM password_reset_tokens
       WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
      [user.id]
    );
    if (parseInt(recentTokens.rows[0].count) >= 3)
      return res.status(429).json({ message: 'ขอรีเซ็ตรหัสได้ไม่เกิน 3 ครั้ง/ชั่วโมง กรุณารอสักครู่' });

    await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.id]);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [user.id, token, expiresAt]
    );

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    // ✅ ส่งผ่าน Brevo API (HTTPS — ใช้ได้บน Render Free)
    const brevoRes = await axios.post(
      'https://api.brevo.com/v3/smtp/email',
      {
        sender: {
          name:  process.env.BREVO_FROM_NAME  || 'Fortune Booking',
          email: process.env.BREVO_FROM_EMAIL,
        },
        to: [{ email }],
        subject: '🔮 Fortune Booking — รีเซ็ตรหัสผ่าน',
        htmlContent: `
          <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:2rem;
                      background:#1a1a1a;color:#f5d48e;border-radius:12px;">
            <h2 style="color:#c9a227;">🔮 Fortune Booking</h2>
            <p>สวัสดีคุณ <strong>${user.name}</strong></p>
            <p>คุณได้ขอรีเซ็ตรหัสผ่าน กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่</p>
            <div style="text-align:center;margin:2rem 0;">
              <a href="${resetLink}"
                 style="background:#c9a227;color:#000;padding:0.9rem 2rem;
                        border-radius:8px;text-decoration:none;font-weight:bold;font-size:1rem;">
                ตั้งรหัสผ่านใหม่
              </a>
            </div>
            <p style="color:#a08050;font-size:0.85rem;">
              ลิงก์นี้จะหมดอายุใน <strong>1 ชั่วโมง</strong><br>
              หากคุณไม่ได้ขอรีเซ็ต สามารถเพิกเฉยอีเมลนี้ได้เลย
            </p>
            <hr style="border-color:#2a2a2a;margin:1.5rem 0;">
            <p style="color:#555;font-size:0.8rem;text-align:center;">Fortune Booking — จองคิวดูดวง</p>
          </div>
        `,
      },
      {
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json',
        },
      }
    );

    console.log('✅ Brevo email sent:', brevoRes.data);
    res.json(successMsg);

  } catch (err) {
    console.error('Forgot password error:', err.response?.data || err.message);
    res.status(500).json({ message: 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่' });
  }
});

// ===================================================
// POST /api/auth/reset-password
// ===================================================
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password)
    return res.status(400).json({ message: 'ข้อมูลไม่ครบ' });

  const { valid, errors } = validatePassword(password);
  if (!valid)
    return res.status(400).json({ message: errors[0], errors });

  try {
    const result = await pool.query(
      `SELECT prt.*, u.email FROM password_reset_tokens prt
       JOIN users u ON prt.user_id = u.id
       WHERE prt.token = $1 AND prt.used = false AND prt.expires_at > NOW()`,
      [token]
    );

    if (!result.rows[0])
      return res.status(400).json({ message: 'ลิงก์หมดอายุหรือไม่ถูกต้อง กรุณาขอรีเซ็ตใหม่' });

    const { user_id } = result.rows[0];
    const hashed = await bcrypt.hash(password, 12);

    await pool.query('UPDATE users SET password = $1 WHERE id = $2', [hashed, user_id]);
    await pool.query('UPDATE password_reset_tokens SET used = true WHERE token = $1', [token]);

    res.json({ message: 'ตั้งรหัสผ่านใหม่สำเร็จ! กรุณาเข้าสู่ระบบ' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
});

// ===================================================
// LINE LOGIN OAUTH
// ===================================================

// GET /api/auth/line/link  — เชื่อม LINE กับบัญชีที่ล็อกอินอยู่แล้ว (owner/admin)
// รับ JWT token ผ่าน query param _token เพราะ browser redirect ไม่สามารถส่ง Authorization header ได้
router.get('/line/link', async (req, res) => {
  if (!LINE_LOGIN_CHANNEL_ID)
    return res.status(500).json({ message: 'ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID' });

  // อ่าน token จาก query param
  const token = req.query._token;
  if (!token)
    return res.status(401).json({ message: 'กรุณาล็อกอินก่อน' });

  let userId;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    userId = decoded.id;
  } catch {
    return res.status(401).json({ message: 'Token ไม่ถูกต้องหรือหมดอายุ' });
  }

  // ฝัง userId ลงใน state เพื่อส่งผ่าน OAuth flow
  const statePayload = `link_${userId}_${Date.now()}`;

  const lineAuthURL =
    'https://access.line.me/oauth2/v2.1/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id:     LINE_LOGIN_CHANNEL_ID,
      redirect_uri:  LINE_CALLBACK_URL,
      state:         statePayload,
      scope:         'profile openid',
    }).toString();

  res.redirect(lineAuthURL);
});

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
          body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #f5f5f5; padding: 1.5rem; text-align: center; }
          .card { background: white; border-radius: 16px; padding: 2rem 1.5rem; max-width: 320px; width: 100%; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
          .icon { font-size: 3rem; margin-bottom: 1rem; }
          h2 { color: #333; margin-bottom: 0.75rem; font-size: 1.2rem; }
          p { color: #666; font-size: 0.9rem; line-height: 1.6; margin-bottom: 1.5rem; }
          .btn { display: block; padding: 0.85rem 1.5rem; background: #06C755; color: white; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1rem; margin-bottom: 0.75rem; }
          .hint { font-size: 0.8rem; color: #999; }
        </style>
        <script>
          window.onload = function() {
            try { window.open('${lineAuthURL}', '_system'); } catch(e) {}
          };
        </script>
      </head>
      <body>
        <div class="card">
          <div class="icon">🌐</div>
          <h2>กรุณาเปิดใน Browser</h2>
          <p>กด <strong>"คัดลอกลิงก์"</strong> แล้วเปิดใน Chrome หรือ Safari เพื่อเข้าสู่ระบบด้วย LINE</p>
          <a href="${lineAuthURL}" class="btn">เปิดใน Browser</a>
          <p class="hint">หรือคัดลอก URL แล้วเปิดใน Chrome:<br><small>${lineAuthURL.substring(0, 50)}...</small></p>
        </div>
      </body>
      </html>
    `);
  }

  res.redirect(lineAuthURL);
});

router.get('/line/callback', async (req, res) => {
  const { code, error, state } = req.query;
  if (error || !code) {
    console.error('LINE callback error:', error);
    return res.redirect(`${FRONTEND_URL}/login?error=line_cancelled`);
  }

  try {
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

    const profileRes = await axios.get('https://api.line.me/v2/profile', {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    const { userId: lineUserId, displayName } = profileRes.data;

    // ── กรณี: เชื่อม LINE กับบัญชีที่มีอยู่แล้ว (owner/admin) ──
    // state มีรูปแบบ link_{userId}_{timestamp}
    if (state && state.startsWith('link_')) {
      const parts = state.split('_');
      const targetUserId = parseInt(parts[1]);

      if (!isNaN(targetUserId)) {
        // ตรวจว่า lineUserId นี้ถูกใช้กับบัญชีอื่นหรือยัง
        const alreadyUsed = await pool.query(
          'SELECT id FROM users WHERE line_user_id = $1 AND id != $2',
          [lineUserId, targetUserId]
        );
        if (alreadyUsed.rows.length > 0) {
          return res.redirect(`${FRONTEND_URL}/line-callback?error=line_already_used`);
        }

        // อัปเดต line_user_id ให้กับบัญชีที่มีอยู่
        await pool.query(
          'UPDATE users SET line_user_id = $1 WHERE id = $2',
          [lineUserId, targetUserId]
        );

        const updatedUser = await pool.query(
          'SELECT id, email, name, role, line_user_id FROM users WHERE id = $1',
          [targetUserId]
        );
        const user = updatedUser.rows[0];
        console.log(`✅ LINE: เชื่อมบัญชีสำเร็จ → ${user.name} (${lineUserId})`);

        const jwtToken = generateToken(user);
        const userEncoded = encodeURIComponent(
          JSON.stringify({ id: user.id, email: user.email, name: user.name, role: user.role })
        );
        return res.redirect(`${FRONTEND_URL}/line-callback?token=${jwtToken}&user=${userEncoded}&linked=1`);
      }
    }

    // ── กรณีปกติ: LINE Login (customer) ──
    let user;
    const found = await pool.query('SELECT * FROM users WHERE line_user_id = $1', [lineUserId]);

    if (found.rows.length === 0) {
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
      user = found.rows[0];
      await pool.query('UPDATE users SET name = $1 WHERE id = $2', [displayName, user.id]);
      user.name = displayName;
      console.log(`✅ LINE: login สำเร็จ → ${displayName} (${lineUserId})`);
    }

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