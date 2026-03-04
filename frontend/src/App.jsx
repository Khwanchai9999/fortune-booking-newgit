// ===================================================
// App.jsx - ไฟล์หลักของ React App
// ตั้งค่า Routing (การนำทางระหว่างหน้า)
// ===================================================

import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';

// Import หน้าต่างๆ
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ShopDetail from './pages/ShopDetail';
import Checkout from './pages/Checkout';
import MyBookings from './pages/MyBookings';
import Notifications from './pages/Notifications';
import OwnerDashboard from './pages/dashboard/OwnerDashboard';
import AdminDashboard from './pages/dashboard/AdminDashboard';

export default function App() {
  return (
    // AuthProvider ครอบทั้งแอปเพื่อให้ทุกหน้าเข้าถึงข้อมูล user ได้
    <AuthProvider>
      <BrowserRouter>
        {/* Navbar แสดงทุกหน้า */}
        <Navbar />

        {/* Routes กำหนดว่า URL ไหน แสดงหน้าไหน */}
        <Routes>
          {/* หน้าที่ทุกคนเข้าได้ */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/shop/:id" element={<ShopDetail />} />

          {/* หน้าที่ต้องล็อกอินก่อน */}
          <Route path="/checkout/:bookingId" element={
            <ProtectedRoute allowedRoles={['customer']}>
              <Checkout />
            </ProtectedRoute>
          } />

          <Route path="/my-bookings" element={
            <ProtectedRoute allowedRoles={['customer']}>
              <MyBookings />
            </ProtectedRoute>
          } />

          <Route path="/notifications" element={
            <ProtectedRoute>
              <Notifications />
            </ProtectedRoute>
          } />

          {/* หน้าเจ้าของร้าน */}
          <Route path="/dashboard/owner" element={
            <ProtectedRoute allowedRoles={['owner']}>
              <OwnerDashboard />
            </ProtectedRoute>
          } />

          {/* หน้า Admin */}
          <Route path="/dashboard/admin" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          } />

          {/* หน้า 404 */}
          <Route path="*" element={
            <div style={{ textAlign: 'center', padding: '5rem', color: '#a08050' }}>
              <div style={{ fontSize: '5rem' }}>🌙</div>
              <h2>404 - ไม่พบหน้านี้</h2>
            </div>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
