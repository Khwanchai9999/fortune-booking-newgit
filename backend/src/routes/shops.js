// ===================================================
// routes/shops.js
// API สำหรับร้านดูดวง
// ===================================================

const router = require('express').Router();
const pool = require('../db');

// ===================================================
// GET /api/shops
// ดูร้านทั้งหมด
// ===================================================
router.get('/', async (req, res) => {
  try {
    const { category } = req.query;

    let query = `
      SELECT s.*, u.name as owner_name
      FROM shops s
      JOIN users u ON s.owner_id = u.id
      WHERE s.is_active = true
    `;

    const params = [];

    if (category) {
      params.push(category);
      query += ` AND s.category = $${params.length}`;
    }

    query += ` ORDER BY s.created_at DESC`;

    const result = await pool.query(query, params);

    res.json({
      shops: result.rows
    });

  } catch (err) {
    console.error('Get shops error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

// ===================================================
// GET /api/shops/:id
// ดูร้านเดียว
// ===================================================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `
      SELECT s.*, u.name as owner_name
      FROM shops s
      JOIN users u ON s.owner_id = u.id
      WHERE s.id = $1
      `,
      [id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: 'ไม่พบร้านนี้' });
    }

    res.json({
      shop: result.rows[0]
    });

  } catch (err) {
    console.error('Get shop error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;