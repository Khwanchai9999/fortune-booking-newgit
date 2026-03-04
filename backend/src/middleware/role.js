// ===================================================
// middleware/role.js
// ทำหน้าที่ตรวจสอบว่าผู้ใช้มีสิทธิ์ทำสิ่งนี้ไหม
// เปรียบเหมือน "พนักงานรักษาความปลอดภัย" ที่ตรวจบัตรพิเศษ
//
// OWASP A01 - Broken Access Control
// ป้องกันโดย: เช็ค role ก่อนทุก API ที่ต้องการสิทธิ์พิเศษ
// ===================================================

// รับ roles ที่อนุญาต เช่น roleMiddleware('admin') หรือ roleMiddleware('admin', 'owner')
const roleMiddleware = (...allowedRoles) => {

  // คืนค่าเป็น middleware function
  return (req, res, next) => {

    // req.user ถูกเซ็ตไว้จาก authMiddleware ก่อนหน้า
    // ถ้าไม่มี user หรือ role ไม่อยู่ในรายการที่อนุญาต
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'คุณไม่มีสิทธิ์ทำสิ่งนี้'
        // หมายเหตุ: ไม่บอกว่า "role ผิด" เพื่อความปลอดภัย (OWASP)
      });
    }

    next(); // มีสิทธิ์ ผ่านได้
  };
};

module.exports = roleMiddleware;
