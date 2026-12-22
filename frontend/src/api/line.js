// ===================================================
// api/line.js
// เริ่มกระบวนการ LINE Login / เชื่อมบัญชี
// ===================================================

import api from './axios';

const VERIFIER_KEY = 'line_verifier';
const toHex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

// เข้าสู่ระบบ: เก็บ verifier ไว้ในแท็บนี้ แล้วส่งเฉพาะ hash ไปกับคำขอ
// คนที่ได้แค่ลิงก์ callback ไปจึงแลก token ไม่ได้
export async function startLineLogin() {
  const verifier = toHex(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const challenge = toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  window.location.href = `${api.defaults.baseURL}/api/auth/line/login?challenge=${challenge}`;
}

export const getLineVerifier = () => sessionStorage.getItem(VERIFIER_KEY) || '';
export const clearLineVerifier = () => sessionStorage.removeItem(VERIFIER_KEY);

// เชื่อม LINE กับบัญชีที่ล็อกอินอยู่ (ขอ URL ผ่าน API จึงไม่ต้องใส่ token ใน URL)
export async function startLineLink() {
  try {
    const res = await api.post('/api/auth/line/link/start');
    window.location.href = res.data.url;
  } catch (err) {
    alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
  }
}
