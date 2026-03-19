// ===================================================
// utils/passwordPolicy.js
// กฎรหัสผ่านตาม OWASP — ใช้ร่วมกันทั้ง backend
// ===================================================

const COMMON_PASSWORDS = [
  'Password1!', 'Password1@', 'Qwerty123!', 'Admin123!',
  'Welcome1!', 'Letmein1!', 'Monkey123!', 'Dragon123!',
  'Master123!', 'Superman1!', 'Batman123!', 'Iloveyou1!',
];

/**
 * ตรวจสอบรหัสผ่านตาม OWASP
 * @returns { valid: boolean, errors: string[] }
 */
function validatePassword(password) {
  const errors = [];

  if (!password || password.length < 8)
    errors.push('ต้องมีความยาวอย่างน้อย 8 ตัวอักษร');

  if (!/[A-Z]/.test(password))
    errors.push('ต้องมีตัวพิมพ์ใหญ่อย่างน้อย 1 ตัว (A-Z)');

  if (!/[a-z]/.test(password))
    errors.push('ต้องมีตัวพิมพ์เล็กอย่างน้อย 1 ตัว (a-z)');

  if (!/[0-9]/.test(password))
    errors.push('ต้องมีตัวเลขอย่างน้อย 1 ตัว (0-9)');

  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password))
    errors.push('ต้องมีอักขระพิเศษอย่างน้อย 1 ตัว เช่น !@#$%^&*');

  if (COMMON_PASSWORDS.includes(password))
    errors.push('รหัสผ่านนี้พบบ่อยเกินไป กรุณาใช้รหัสที่ไม่ซ้ำกัน');

  return { valid: errors.length === 0, errors };
}

module.exports = { validatePassword };