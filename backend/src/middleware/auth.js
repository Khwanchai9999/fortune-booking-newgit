// ===================================================
// middleware/auth.js
// ทำหน้าที่ตรวจสอบว่าผู้ใช้ล็อกอินแล้วหรือยัง
// เปรียบเหมือน "ยาม" ที่คอยตรวจบัตรก่อนเข้าอาคาร
//
// OWASP A07 - Identification and Authentication Failures
// ป้องกันโดย: ตรวจ JWT Token ทุก request
// ===================================================

const jwt = require('jsonwebtoken');

// middleware คือฟังก์ชันที่รัน "ก่อน" ที่ request จะถึง route จริงๆ
// req = ข้อมูลที่ client ส่งมา
// res = สิ่งที่ server จะตอบกลับ
// next = ฟังก์ชันสำหรับบอกว่า "ผ่านแล้ว ไปต่อได้"
const authMiddleware = (req, res, next) => {

  // ดึง token จาก Header ของ request
  // format ของ header: "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // เอาแค่ส่วนหลัง "Bearer "

  // ถ้าไม่มี token = ยังไม่ได้ล็อกอิน
  if (!token) {
    return res.status(401).json({ message: 'กรุณาล็อกอินก่อน' });
  }

  try {
    // ตรวจสอบว่า token ถูกต้องและยังไม่หมดอายุ
    // jwt.verify จะ decode token ออกมาเป็นข้อมูล user
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // เก็บข้อมูล user ไว้ใน req เพื่อให้ route ถัดไปนำไปใช้ได้
    req.user = decoded; // มี id, role, name, email

    next(); // ผ่านแล้ว ไปต่อได้
  } catch (err) {
    // Token ไม่ถูกต้อง หรือหมดอายุ
    return res.status(401).json({ message: 'Token ไม่ถูกต้องหรือหมดอายุ' });
  }
};

module.exports = authMiddleware;
