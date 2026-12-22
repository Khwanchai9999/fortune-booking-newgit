// ===================================================
// ตั้งรหัสผ่านใหม่ให้บัญชี (ใช้กับแอดมินที่ไม่มีอีเมลจริง)
//   npm run set-password -- admin@fortune.com
// ===================================================

require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcrypt');
const pool = require('../src/db');
const { validatePassword } = require('../src/utils/passwordPolicy');

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // ให้ readline พิมพ์คำถามก่อน แล้วค่อยปิดการแสดงผล ไม่งั้นคำถามจะถูกลบจากจอ
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
    rl._writeToOutput = () => {}; // ไม่แสดงรหัสผ่านบนจอ
  });
}

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error('ระบุอีเมล เช่น npm run set-password -- admin@fortune.com');
  const password = await askHidden('รหัสผ่านใหม่: ');
  const { valid, errors } = validatePassword(password);
  if (!valid) throw new Error(errors.join(', '));
  if (password !== await askHidden('พิมพ์อีกครั้ง: ')) throw new Error('รหัสผ่านไม่ตรงกัน');

  const result = await pool.query(
    'UPDATE users SET password = $1, token_version = token_version + 1 WHERE email = $2 AND deleted_at IS NULL',
    [await bcrypt.hash(password, 12), email]
  );
  if (!result.rowCount) throw new Error('ไม่พบบัญชีนี้');
  console.log('✅ ตั้งรหัสผ่านใหม่สำเร็จ');
}

main().catch((err) => { console.error('❌', err.message); process.exitCode = 1; }).finally(() => pool.end());
