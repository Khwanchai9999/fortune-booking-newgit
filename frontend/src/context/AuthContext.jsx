// ===================================================
// context/AuthContext.jsx
// จัดการ state ของผู้ใช้ที่ล็อกอินอยู่ทั้งแอป
// ใช้ React Context เพื่อให้ทุก component เข้าถึงได้
// ===================================================

import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

// สร้าง Context (เปรียบเหมือน "กล่องกลาง" เก็บข้อมูล)
const AuthContext = createContext(null);

// AuthProvider = ครอบทั้งแอปเพื่อให้ทุกหน้าเข้าถึง context ได้
export function AuthProvider({ children }) {

  // โหลด user จาก localStorage (เผื่อ refresh หน้า)
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

  // ดึงข้อมูล user ล่าสุดจาก server ทุกครั้งที่เปิดแอป
  // เพื่อให้ line_user_id และข้อมูลอื่น ๆ เป็นปัจจุบันเสมอ
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    api.get('/api/auth/me')
      .then(res => {
        const freshUser = res.data.user;
        localStorage.setItem('user', JSON.stringify(freshUser));
        setUser(freshUser);
      })
      .catch((err) => {
        // ออกจากระบบเฉพาะเมื่อ token ใช้ไม่ได้จริง ถ้า server กำลังตื่นหรือเน็ตหลุดให้คงไว้
        if (err.response?.status !== 401) return;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      });
  }, []);

  // ฟังก์ชัน login: เก็บ token และ user ลง localStorage
  const login = (token, userData) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  // ฟังก์ชัน logout: ลบข้อมูลทั้งหมด
  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  // รีเฟรช user ใน context (เรียกหลังเชื่อม LINE หรืออัปเดตโปรไฟล์)
  const refreshUser = async () => {
    try {
      const res = await api.get('/api/auth/me');
      const freshUser = res.data.user;
      localStorage.setItem('user', JSON.stringify(freshUser));
      setUser(freshUser);
    } catch { }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

// Custom hook สำหรับใช้งานง่ายขึ้น
// แทนที่จะเขียน useContext(AuthContext) ทุกครั้ง
export const useAuth = () => useContext(AuthContext);
