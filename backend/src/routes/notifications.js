// ===================================================
// routes/notifications.js
// จัดการ API เกี่ยวกับการแจ้งเตือนในระบบ
// ===================================================

const router = require('../utils/asyncRouter')();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const { isId } = require('../utils/validate');

router.param('id', (req, res, next, value) =>
  isId(value) ? next() : res.status(404).json({ message: 'ไม่พบข้อมูล' }));


// ===================================================
// GET /api/notifications - ดูการแจ้งเตือนของตัวเอง
// ===================================================
router.get('/', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,  // ดูแค่ 20 อันล่าสุด
      [req.user.id]
    );

    // นับจำนวนที่ยังไม่ได้อ่าน
    const unreadCount = result.rows.filter(n => !n.is_read).length;

    res.json({
      notifications: result.rows,
      unread_count: unreadCount
    });
  } catch (err) {
    console.error('Get notifications error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PATCH /api/notifications/read-all - มาร์คอ่านทั้งหมด
// ===================================================
router.patch('/read-all', authMiddleware, async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1',
      [req.user.id]
    );

    res.json({ message: 'มาร์คอ่านทั้งหมดแล้ว' });
  } catch (err) {
    console.error('Read all notifications error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});


// ===================================================
// PATCH /api/notifications/:id/read - มาร์คอ่านอันเดียว
// ===================================================
router.patch('/:id/read', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // ต้องเป็นของตัวเองเท่านั้น (OWASP A01)
    await pool.query(
      'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    res.json({ message: 'มาร์คอ่านแล้ว' });
  } catch (err) {
    console.error('Read notification error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;
