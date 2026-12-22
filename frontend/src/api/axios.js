// ===================================================
// api/axios.js
// ตั้งค่า axios ให้ส่ง JWT token ทุก request อัตโนมัติ
// เปรียบเหมือน "ผู้ส่งสาร" ที่ติดบัตรประจำตัวทุกครั้ง
// ===================================================

import axios from 'axios';

// สร้าง instance ของ axios ที่มีค่าเริ่มต้น
const api = axios.create({
  // baseURL อ่านจาก .env (VITE_ prefix = ให้ frontend อ่านได้)
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
});

// ===== Request Interceptor =====
// ทำงานก่อนส่ง request ทุกครั้ง
api.interceptors.request.use(
  (config) => {
    // ดึง token จาก localStorage
    const token = localStorage.getItem('token');

    // ถ้ามี token ให้ใส่ใน Header
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ===== Response Interceptor =====
// ทำงานหลังได้รับ response ทุกครั้ง
api.interceptors.response.use(
  (response) => response, // ถ้าสำเร็จ ส่งต่อเลย

  (error) => {
    // ถ้า token หมดอายุ (401) ให้ logout อัตโนมัติ
    // ยกเว้นหน้าล็อกอินเอง ไม่งั้นข้อความ "รหัสผ่านผิด" จะหายเพราะหน้าถูกโหลดใหม่
    if (error.response?.status === 401 && !error.config?.url?.includes('/api/auth/login')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login'; // redirect ไปหน้า login
    }
    return Promise.reject(error);
  }
);

export default api;
