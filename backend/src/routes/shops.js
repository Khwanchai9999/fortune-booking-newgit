// ===================================================
// routes/shops.js
// ===================================================

const router = require('../utils/asyncRouter')();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { uploadShopImage } = require('../middleware/upload');
const { SHOP_CATEGORIES } = require('../constants/shopCategories');
const { checkShopInput } = require('../utils/shopInput');
const { isId, sendError } = require('../utils/validate');

router.param('id', (req, res, next, value) =>
  isId(value) ? next() : res.status(404).json({ message: 'ไม่พบร้านนี้' }));

// รายการสาธารณะไม่ส่งข้อมูลบัญชีธนาคาร (ลูกค้าได้รับหลังจองแล้ว)
const PUBLIC_LIST_COLUMNS = `s.id, s.owner_id, s.name, s.description, s.category, s.price, s.image_url,
  s.is_active, s.created_at, s.theme_primary, s.theme_bg_color, s.banner_url`;

// ตรวจสอบว่าเป็นเจ้าของร้าน "ก่อน" รับไฟล์อัปโหลด
async function checkShopOwner(req, res, next) {
  try {
    const check = await pool.query('SELECT owner_id FROM shops WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
    if (!check.rows[0]) return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    if (req.user.role !== 'admin' && check.rows[0].owner_id !== req.user.id)
      return res.status(403).json({ message: 'ไม่มีสิทธิ์แก้ไขร้านนี้' });
    next();
  } catch (err) { sendError(res, err, 'Check shop owner error:'); }
}

router.get('/', async (req, res) => {
  try {
    const { category } = req.query;
    let query = `SELECT ${PUBLIC_LIST_COLUMNS}, u.name as owner_name FROM shops s JOIN users u ON s.owner_id = u.id WHERE s.is_active = true AND s.deleted_at IS NULL`;
    const params = [];
    if (category) { params.push(category); query += ` AND s.category = $${params.length}`; }
    query += ` ORDER BY s.created_at DESC`;
    const result = await pool.query(query, params);
    res.json({ shops: result.rows });
  } catch (err) { sendError(res, err, 'Shops error:'); }
});

router.get('/my/shop', authMiddleware, roleMiddleware('owner'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.*, u.name as owner_name FROM shops s JOIN users u ON s.owner_id = u.id WHERE s.owner_id = $1 AND s.deleted_at IS NULL ORDER BY s.created_at DESC`,
      [req.user.id]
    );
    res.json({ shops: result.rows });
  } catch (err) { sendError(res, err, 'Shops error:'); }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.*, u.name as owner_name FROM shops s JOIN users u ON s.owner_id = u.id WHERE s.id = $1 AND s.is_active = true AND s.deleted_at IS NULL`,
      [req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    // หน้านี้ไม่ต้องล็อกอิน จึงไม่ส่งเลขบัญชี ลูกค้าจะได้เลขบัญชีหลังจอง
    const { bank_name, bank_account, bank_account_name, ...shop } = result.rows[0];
    res.json({ shop });
  } catch (err) { sendError(res, err, 'Shops error:'); }
});

router.post('/', authMiddleware, roleMiddleware('owner', 'admin'), uploadShopImage.fields([{name:'image',maxCount:1},{name:'theme_bg_image_file',maxCount:1},{name:'banner_url_file',maxCount:1}]), async (req, res) => {
  try {
    const {
      name, description, category, price,
      bank_name, bank_account, bank_account_name,
      line_contact_url, line_id, contact_phone, contact_note,
      owner_reminder_minutes,
      theme_primary, theme_bg_color, theme_bg_image, banner_url, welcome_text,
    } = req.body;

    const problem = checkShopInput(req.body);
    if (problem) return res.status(400).json({ message: problem });
    if (!name) return res.status(400).json({ message: 'กรุณากรอกชื่อร้าน' });
    if (category && !SHOP_CATEGORIES.includes(category)) return res.status(400).json({ message: 'ประเภทร้านไม่ถูกต้อง' });
    if (!line_contact_url?.trim()) return res.status(400).json({ message: 'กรุณากรอกลิงก์ LINE ร้าน' });
    if (!line_contact_url.startsWith('https://')) return res.status(400).json({ message: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' });
    if (!line_id?.trim()) return res.status(400).json({ message: 'กรุณากรอก LINE ID ร้าน' });
    if (!contact_phone?.trim()) return res.status(400).json({ message: 'กรุณากรอกเบอร์โทรร้าน' });
    if (!contact_note?.trim()) return res.status(400).json({ message: 'กรุณากรอกคำแนะนำการติดต่อ' });

    const ownerMins = owner_reminder_minutes ? parseInt(owner_reminder_minutes) : 30;
    if (isNaN(ownerMins) || ownerMins < 1 || ownerMins > 1440) return res.status(400).json({ message: 'เวลาแจ้งเตือนต้องอยู่ระหว่าง 1–1440 นาที' });

    const image_url = req.files?.image?.[0]?.path || null;
    const theme_bg_image_upload  = req.files?.theme_bg_image_file?.[0]?.path || null;
    const banner_url_upload       = req.files?.banner_url_file?.[0]?.path     || null;

    const result = await pool.query(
      `INSERT INTO shops (owner_id,name,description,category,price,image_url,bank_name,bank_account,bank_account_name,line_contact_url,line_id,contact_phone,contact_note,owner_reminder_minutes,theme_primary,theme_bg_color,theme_bg_image,banner_url,welcome_text)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [req.user.id,name,description,category || null,price || 0,image_url,bank_name,bank_account,bank_account_name,line_contact_url,line_id,contact_phone,contact_note,ownerMins,
       theme_primary||'#c9a227', theme_bg_color||'#0a0a0a', theme_bg_image_upload||theme_bg_image||null, banner_url_upload||banner_url||null, welcome_text||null]
    );
    res.status(201).json({ message: 'สร้างร้านสำเร็จ', shop: result.rows[0] });
  } catch (err) { sendError(res, err, 'Shops error:'); }
});

// owner แก้ร้านตัวเอง + admin แก้ได้ทุกร้าน
router.put('/:id', authMiddleware, checkShopOwner, uploadShopImage.fields([{name:'image',maxCount:1},{name:'theme_bg_image_file',maxCount:1},{name:'banner_url_file',maxCount:1}]), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name, description, category, price,
      bank_name, bank_account, bank_account_name,
      line_contact_url, line_id, contact_phone, contact_note,
      owner_reminder_minutes,
      theme_primary, theme_bg_color, theme_bg_image, banner_url, welcome_text,
    } = req.body;

    const problem = checkShopInput(req.body);
    if (problem) return res.status(400).json({ message: problem });

    if (category && !SHOP_CATEGORIES.includes(category)) return res.status(400).json({ message: 'ประเภทร้านไม่ถูกต้อง' });
    if (line_contact_url !== undefined) {
      if (!line_contact_url.trim()) return res.status(400).json({ message: 'กรุณากรอกลิงก์ LINE ร้าน' });
      if (!line_contact_url.startsWith('https://')) return res.status(400).json({ message: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' });
    }
    if (line_id !== undefined && !line_id.trim()) return res.status(400).json({ message: 'กรุณากรอก LINE ID ร้าน' });
    if (contact_phone !== undefined && !contact_phone.trim()) return res.status(400).json({ message: 'กรุณากรอกเบอร์โทรร้าน' });
    if (contact_note !== undefined && !contact_note.trim()) return res.status(400).json({ message: 'กรุณากรอกคำแนะนำการติดต่อ' });

    const image_url              = req.files?.image?.[0]?.path              || undefined;
    const theme_bg_image_upload  = req.files?.theme_bg_image_file?.[0]?.path || null;
    const banner_url_upload       = req.files?.banner_url_file?.[0]?.path     || null;
    const updates = []; const params = []; let p = 1;
    const add = (col, val) => { updates.push(`${col} = $${p++}`); params.push(val); };

    if (name)                        add('name', name);
    if (description !== undefined)   add('description', description);
    if (category)                    add('category', category);
    if (price !== undefined)         add('price', price || 0);
    if (bank_name !== undefined)     add('bank_name', bank_name);
    if (bank_account !== undefined)  add('bank_account', bank_account);
    if (bank_account_name !== undefined) add('bank_account_name', bank_account_name);
    if (line_contact_url !== undefined)  add('line_contact_url', line_contact_url);
    if (line_id !== undefined)       add('line_id', line_id);
    if (contact_phone !== undefined) add('contact_phone', contact_phone);
    if (contact_note !== undefined)  add('contact_note', contact_note);
    if (owner_reminder_minutes !== undefined) {
      const m = parseInt(owner_reminder_minutes);
      if (!isNaN(m) && m >= 1) add('owner_reminder_minutes', m);
    }
    if (image_url)                   add('image_url', image_url);
    if (theme_primary !== undefined)     add('theme_primary', theme_primary);
    if (theme_bg_color !== undefined)    add('theme_bg_color', theme_bg_color);
    if (theme_bg_image_upload !== null)  add('theme_bg_image', theme_bg_image_upload);
    else if (theme_bg_image !== undefined) add('theme_bg_image', theme_bg_image || null);
    if (banner_url_upload !== null)      add('banner_url', banner_url_upload);
    else if (banner_url !== undefined)   add('banner_url', banner_url || null);
    if (welcome_text !== undefined)      add('welcome_text', welcome_text || null);

    if (updates.length === 0) return res.status(400).json({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });

    params.push(id);
    const result = await pool.query(`UPDATE shops SET ${updates.join(', ')} WHERE id = $${p} RETURNING *`, params);
    res.json({ message: 'แก้ไขร้านสำเร็จ', shop: result.rows[0] });
  } catch (err) { sendError(res, err, 'Shops error:'); }
});

module.exports = router;
