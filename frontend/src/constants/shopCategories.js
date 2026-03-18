// ===================================================
// constants/shopCategories.js
// รายการประเภทร้านดูดวงที่อนุญาต (fixed list)
// ใช้ร่วมกันทั้ง frontend (Home filter, Owner form)
// ส่วน backend มีไฟล์แยกที่ backend/src/constants/shopCategories.js
// ===================================================

export const SHOP_CATEGORIES = [
  'ไพ่ทาโรต์',
  'โหราศาสตร์',
  'ดูลายมือ',
  'ดูไพ่ยิปซี',
  'ฮวงจุ้ย',
];

// สำหรับหน้า filter (มี "ทั้งหมด" นำหน้า)
export const FILTER_CATEGORIES = ['ทั้งหมด', ...SHOP_CATEGORIES];