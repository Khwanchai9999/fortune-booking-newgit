// ===================================================
// context/AuthContext.jsx
// จัดการ state ของผู้ใช้ที่ล็อกอินอยู่ทั้งแอป
// ใช้ React Context เพื่อให้ทุก component เข้าถึงได้
// ===================================================

import { createContext, useContext, useState } from 'react';

// สร้าง Context (เปรียบเหมือน "กล่องกลาง" เก็บข้อมูล)
const AuthContext = createContext(null);

// AuthProvider = ครอบทั้งแอปเพื่อให้ทุกหน้าเข้าถึง context ได้
export function AuthProvider({ children }) {

  // โหลด user จาก localStorage (เผื่อ refresh หน้า)
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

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

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Custom hook สำหรับใช้งานง่ายขึ้น
// แทนที่จะเขียน useContext(AuthContext) ทุกครั้ง
export const useAuth = () => useContext(AuthContext);
