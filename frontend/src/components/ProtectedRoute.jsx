// ===================================================
// components/ProtectedRoute.jsx
// ป้องกันหน้าที่ต้องล็อกอินก่อนเข้า
// ถ้ายังไม่ได้ล็อกอิน จะ redirect ไปหน้า login
// ===================================================

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// allowedRoles = array ของ role ที่เข้าได้ เช่น ['admin'] หรือ ['owner', 'admin']
export default function ProtectedRoute({ children, allowedRoles }) {
  const { user } = useAuth();

  // ถ้าไม่ได้ล็อกอิน redirect ไปหน้า login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // ถ้ากำหนด allowedRoles และ role ไม่ตรง
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />; // ไป home แทน
  }

  // ผ่านทุกเงื่อนไข แสดงหน้านั้นได้
  return children;
}
