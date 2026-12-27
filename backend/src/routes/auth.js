// ===================================================
// routes/auth.js  ── Brevo API + OWASP password policy
// ===================================================

const router = require('../utils/asyncRouter')();
const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const axios  = require('axios');
const crypto = require('crypto');
const pool   = require('../db');
const authMiddleware = require('../middleware/auth');
const { validatePassword } = require('../utils/passwordPolicy');
const { sendError } = require('../utils/validate');
const { EMAIL_SEND_ENABLED, LINE_API_BASE, BREVO_API_URL } = require('../config/env');

const {
  LINE_LOGIN_CHANNEL_ID,
  LINE_LOGIN_CHANNEL_SECRET,
  LINE_CALLBACK_URL,
  FRONTEND_URL,
} = require('../config/line');

// เก็บเฉพาะ hash ของ token/state ลงฐานข้อมูล
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('hex');
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });
const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role, tv: user.token_version },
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
    if ([email, password, name].some((v) => typeof v !== 'string') || (phone && typeof phone !== 'string'))
      return res.status(400).json({ message: 'ข้อมูลไม่ถูกต้อง' });
    // โดเมน @line.user สงวนไว้ให้บัญชีที่สร้างจาก LINE
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.toLowerCase().endsWith('@line.user'))
      return res.status(400).json({ message: 'รูปแบบอีเมลไม่ถูกต้อง' });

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
    sendError(res, err, 'Register error:');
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
// ล้างรายการเก่าเป็นระยะ ไม่ให้หน่วยความจำโตจากอีเมลที่ถูกสุ่มยิง
setInterval(() => {
  const now = Date.now();
  for (const [key, r] of loginAttempts) if (now - r.last > LOCKOUT_MS) loginAttempts.delete(key);
}, LOCKOUT_MS).unref();

// ใช้เทียบรหัสเมื่อไม่พบอีเมล ให้ใช้เวลาเท่ากัน จะได้เดาไม่ได้ว่าอีเมลไหนมีบัญชี
const DUMMY_HASH = bcrypt.hashSync(randomToken(), 12);

function getAttemptRecord(email) {
  if (!loginAttempts.has(email)) {
    loginAttempts.set(email, { count: 0, lockedUntil: null });
  }
  return loginAttempts.get(email);
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
      return res.status(400).json({ message: 'กรุณากรอกอีเมลและรหัสผ่าน' });

    const record = getAttemptRecord(email.toLowerCase());
    const now = Date.now();
    record.last = now;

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

    const result = await pool.query('SELECT * FROM users WHERE email = $1 AND deleted_at IS NULL', [email]);
    const user = result.rows[0];
    const isValid = (await bcrypt.compare(password, user?.password || DUMMY_HASH)) && !!user;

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
      user: publicUser(user),
    });
  } catch (err) {
    console.error('Login error:', err.message);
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
    // ทำได้แค่ยกเลิกการเชื่อม การเชื่อมใหม่ต้องผ่าน LINE OAuth เท่านั้น
    if (req.body.line_user_id !== null)
      return res.status(400).json({ message: 'กรุณาเชื่อม LINE ผ่านปุ่มเข้าสู่ระบบ LINE' });
    // บัญชีที่สร้างจาก LINE ไม่มีรหัสผ่าน ถ้ายกเลิกการเชื่อมจะเข้าระบบไม่ได้อีก
    if (req.user.email.endsWith('@line.user'))
      return res.status(400).json({ message: 'บัญชีนี้เข้าสู่ระบบด้วย LINE เท่านั้น จึงยกเลิกการเชื่อมไม่ได้' });
    await pool.query('UPDATE users SET line_user_id = NULL WHERE id = $1', [req.user.id]);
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
  if (typeof email !== 'string' || !email)
    return res.status(400).json({ message: 'กรุณากรอกอีเมล' });

  const successMsg = { message: 'หากอีเมลนี้มีในระบบ คุณจะได้รับอีเมลภายในไม่กี่นาที' };

  try {
    const result = await pool.query('SELECT id, name FROM users WHERE email = $1 AND deleted_at IS NULL', [email]);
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
      return res.json(successMsg); // ตอบเหมือนกันเสมอ ไม่บอกว่ามีบัญชีนี้หรือไม่

    // ยกเลิกลิงก์เก่า (ไม่ลบแถว เพื่อให้การนับ 3 ครั้ง/ชั่วโมงยังทำงาน)
    await pool.query('UPDATE password_reset_tokens SET used = true WHERE user_id = $1', [user.id]);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [user.id, sha256(token), expiresAt]
    );

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    if (!EMAIL_SEND_ENABLED) {
      console.log('🔕 [dry-run] ไม่ได้ส่งอีเมล (EMAIL_SEND_ENABLED ไม่ได้เปิด)');
      return res.json(successMsg);
    }

    // ✅ ส่งผ่าน Brevo API (HTTPS — ใช้ได้บน Render Free)
    const brevoRes = await axios.post(
      BREVO_API_URL,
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
            <p>สวัสดีคุณ <strong>${escapeHtml(user.name)}</strong></p>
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

    console.log('✅ Brevo email sent:', brevoRes.data?.messageId);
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
  if (typeof token !== 'string' || typeof password !== 'string' || !token || !password)
    return res.status(400).json({ message: 'ข้อมูลไม่ครบ' });

  const { valid, errors } = validatePassword(password);
  if (!valid)
    return res.status(400).json({ message: errors[0], errors });

  try {
    const hashed = await bcrypt.hash(password, 12);

    // ใช้ token และเปลี่ยนรหัสในคำสั่งเดียว กันการใช้ลิงก์เดิมซ้ำพร้อมกัน
    const result = await pool.query(
      `WITH used_token AS (
         UPDATE password_reset_tokens SET used = true
         WHERE token = $1 AND used = false AND expires_at > NOW()
         RETURNING user_id
       )
       UPDATE users SET password = $2, token_version = token_version + 1
       FROM used_token WHERE users.id = used_token.user_id AND users.deleted_at IS NULL
       RETURNING users.id`,
      [sha256(token), hashed]
    );

    if (!result.rows[0])
      return res.status(400).json({ message: 'ลิงก์หมดอายุหรือไม่ถูกต้อง กรุณาขอรีเซ็ตใหม่' });

    res.json({ message: 'ตั้งรหัสผ่านใหม่สำเร็จ! กรุณาเข้าสู่ระบบ' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  }
});

// ===================================================
// LINE LOGIN OAUTH
//
// - state เป็นค่าสุ่ม เก็บแบบ hash มีอายุ 10 นาที ใช้ได้ครั้งเดียว
// - ไม่ส่ง JWT ผ่าน URL: ส่งเป็น code ครั้งเดียว แล้วให้หน้าเว็บมาแลก
// - login: ต้องมี verifier ที่อยู่ในเบราว์เซอร์ที่เริ่มล็อกอินเท่านั้น
// - link: ต้องยืนยันด้วย token ของบัญชีเดียวกับที่กดเชื่อม
// ===================================================

const STATE_TTL = "NOW() + INTERVAL '10 minutes'";

async function createLineAuthURL(mode, userId, challenge) {
  const state = randomToken();
  await pool.query('DELETE FROM oauth_states WHERE expires_at < NOW()');
  await pool.query(
    `INSERT INTO oauth_states (state_hash, mode, user_id, challenge, expires_at) VALUES ($1, $2, $3, $4, ${STATE_TTL})`,
    [sha256(state), mode, userId, challenge]
  );
  return 'https://access.line.me/oauth2/v2.1/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id:     LINE_LOGIN_CHANNEL_ID,
      redirect_uri:  LINE_CALLBACK_URL,
      state,
      scope:         'profile openid',
    }).toString();
}

async function createHandoff(mode, userId, lineUserId, challenge) {
  const code = randomToken();
  await pool.query('DELETE FROM oauth_handoffs WHERE expires_at < NOW()');
  await pool.query(
    `INSERT INTO oauth_handoffs (code_hash, mode, user_id, line_user_id, challenge, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 minutes')`,
    [sha256(code), mode, userId, lineUserId, challenge]
  );
  return code;
}

// POST /api/auth/line/link/start — เริ่มเชื่อม LINE กับบัญชีที่ล็อกอินอยู่
router.post('/line/link/start', authMiddleware, async (req, res) => {
  if (!LINE_LOGIN_CHANNEL_ID)
    return res.status(500).json({ message: 'ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID' });
  try {
    res.json({ url: await createLineAuthURL('link', req.user.id, null) });
  } catch (err) {
    sendError(res, err, 'LINE link start error:');
  }
});

// POST /api/auth/line/link/confirm — บันทึกการเชื่อม หลังกลับมาจาก LINE
router.post('/line/link/confirm', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM oauth_handoffs
       WHERE code_hash = $1 AND mode = 'link' AND user_id = $2 AND expires_at > NOW()
       RETURNING line_user_id`,
      [sha256(req.body.code), req.user.id]
    );
    if (!result.rows[0])
      return res.status(400).json({ message: 'การเชื่อม LINE หมดอายุ กรุณาลองใหม่' });

    await pool.query('UPDATE users SET line_user_id = $1 WHERE id = $2', [result.rows[0].line_user_id, req.user.id]);
    res.json({ message: 'เชื่อม LINE สำเร็จ' });
  } catch (err) {
    if (err.code === '23505')
      return res.status(409).json({ message: 'บัญชี LINE นี้ถูกเชื่อมกับผู้ใช้อื่นแล้ว กรุณาใช้บัญชี LINE อื่น' });
    sendError(res, err, 'LINE link confirm error:');
  }
});

// POST /api/auth/line/exchange — แลก code เป็น token หลังล็อกอินด้วย LINE
router.post('/line/exchange', async (req, res) => {
  const { code, verifier } = req.body;
  if (typeof code !== 'string' || typeof verifier !== 'string')
    return res.status(400).json({ message: 'ข้อมูลไม่ครบ' });
  try {
    const result = await pool.query(
      `DELETE FROM oauth_handoffs
       WHERE code_hash = $1 AND mode = 'login' AND challenge = $2 AND expires_at > NOW()
       RETURNING user_id`,
      [sha256(code), sha256(verifier)]
    );
    const found = result.rows[0] && await pool.query(
      'SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL', [result.rows[0].user_id]
    );
    const user = found?.rows[0];
    if (!user)
      return res.status(400).json({ message: 'การเข้าสู่ระบบหมดอายุ กรุณาลองใหม่' });

    res.json({ token: generateToken(user), user: publicUser(user) });
  } catch (err) {
    sendError(res, err, 'LINE exchange error:');
  }
});

// GET /api/auth/line/login?challenge=<sha256 ของ verifier ในเบราว์เซอร์>
router.get('/line/login', async (req, res) => {
  if (!LINE_LOGIN_CHANNEL_ID)
    return res.status(500).json({ message: 'ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID' });

  const ua = req.headers['user-agent'] || '';
  const isLineApp = ua.includes('Line/');

  if (isLineApp) {
    // openExternalBrowser=1 ให้แอป LINE เปิดลิงก์ในเบราว์เซอร์หลักของเครื่อง
    const externalUrl = `${FRONTEND_URL}/login?openExternalBrowser=1`;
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
      </head>
      <body>
        <div class="card">
          <div class="icon">🌐</div>
          <h2>กรุณาเปิดใน Browser</h2>
          <p>กด <strong>"เปิดใน Browser"</strong> แล้วกดเข้าสู่ระบบด้วย LINE อีกครั้ง</p>
          <a href="${externalUrl}" class="btn">เปิดใน Browser</a>
          <p class="hint">หรือเปิดเว็บไซต์ใน Chrome / Safari</p>
        </div>
      </body>
      </html>
    `);
  }

  const { challenge } = req.query;
  if (!/^[0-9a-f]{64}$/.test(challenge || '')) return res.redirect(`${FRONTEND_URL}/login`);
  try {
    res.redirect(await createLineAuthURL('login', null, challenge));
  } catch (err) {
    console.error('LINE login error:', err.message);
    res.redirect(`${FRONTEND_URL}/login?error=line_failed`);
  }
});

router.get('/line/callback', async (req, res) => {
  const { code, error, state } = req.query;
  if (error || !code || !state) {
    console.error('LINE callback error:', error);
    return res.redirect(`${FRONTEND_URL}/login?error=line_cancelled`);
  }

  try {
    // ใช้ state ได้ครั้งเดียว และต้องเป็นค่าที่เราออกให้เท่านั้น
    const stateResult = await pool.query(
      'DELETE FROM oauth_states WHERE state_hash = $1 AND expires_at > NOW() RETURNING mode, user_id, challenge',
      [sha256(state)]
    );
    const saved = stateResult.rows[0];
    if (!saved) return res.redirect(`${FRONTEND_URL}/login?error=line_failed`);

    const tokenRes = await axios.post(
      `${LINE_API_BASE}/oauth2/v2.1/token`,
      new URLSearchParams({
        grant_type:    'authorization_code',
        code:          String(code),
        redirect_uri:  LINE_CALLBACK_URL,
        client_id:     LINE_LOGIN_CHANNEL_ID,
        client_secret: LINE_LOGIN_CHANNEL_SECRET,
      }).toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const { access_token } = tokenRes.data;

    const profileRes = await axios.get(`${LINE_API_BASE}/v2/profile`, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    const { userId: lineUserId, displayName } = profileRes.data;

    // ── กรณี: เชื่อม LINE กับบัญชีที่มีอยู่แล้ว ──
    if (saved.mode === 'link') {
      const alreadyUsed = await pool.query(
        'SELECT id FROM users WHERE line_user_id = $1 AND id != $2 AND deleted_at IS NULL',
        [lineUserId, saved.user_id]
      );
      if (alreadyUsed.rows.length > 0) {
        return res.redirect(`${FRONTEND_URL}/line-callback?error=line_already_used`);
      }
      const linkCode = await createHandoff('link', saved.user_id, lineUserId, null);
      return res.redirect(`${FRONTEND_URL}/line-callback?link_code=${linkCode}`);
    }

    // ── กรณีปกติ: LINE Login ──
    let user;
    const found = await pool.query(
      'SELECT * FROM users WHERE line_user_id = $1 ORDER BY (deleted_at IS NULL) DESC LIMIT 1',
      [lineUserId]
    );

    if (found.rows[0]?.deleted_at) {
      return res.redirect(`${FRONTEND_URL}/login?error=line_failed`); // บัญชีถูกปิดแล้ว
    }

    if (found.rows.length === 0) {
      const fakeEmail  = `line_${lineUserId}@line.user`;
      const fakePwHash = await bcrypt.hash(randomToken(), 10);
      const newRow = await pool.query(
        `INSERT INTO users (email, password, name, role, line_user_id)
         VALUES ($1, $2, $3, 'customer', $4)
         RETURNING id`,
        [fakeEmail, fakePwHash, displayName, lineUserId]
      );
      user = newRow.rows[0];
      console.log('✅ LINE: สร้าง user ใหม่ id', user.id);
    } else {
      user = found.rows[0];
      // อัปเดตชื่อเฉพาะบัญชีที่สร้างจาก LINE ไม่เขียนทับชื่อบัญชีอีเมล
      if (user.email.endsWith('@line.user')) {
        await pool.query('UPDATE users SET name = $1 WHERE id = $2', [displayName, user.id]);
      }
      console.log('✅ LINE: login สำเร็จ id', user.id);
    }

    const handoff = await createHandoff('login', user.id, null, saved.challenge);
    res.redirect(`${FRONTEND_URL}/line-callback?code=${handoff}`);
  } catch (err) {
    console.error('LINE callback error:', err.response?.data || err.message);
    res.redirect(`${FRONTEND_URL}/login?error=line_failed`);
  }
});

module.exports = router;
