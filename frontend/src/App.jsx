// ===================================================
// App.jsx  ── อัปเดต: เพิ่ม Route /line-callback + forgot/reset password
// ===================================================

import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import ServerWaking from './components/ServerWaking';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ShopDetail from './pages/ShopDetail';
import Checkout from './pages/Checkout';
import MyBookings from './pages/MyBookings';
import Notifications from './pages/Notifications';
import OwnerDashboard from './pages/dashboard/OwnerDashboard';
import AdminDashboard from './pages/dashboard/AdminDashboard';
import LineCallback from './pages/LineCallback';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <ServerWaking />
        <Routes>
          {/* หน้าที่ทุกคนเข้าได้ */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/shop/:id" element={<ShopDetail />} />

          {/* LINE OAuth callback */}
          <Route path="/line-callback" element={<LineCallback />} />

          {/* Forgot / Reset Password */}
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* หน้าที่ต้องล็อกอินก่อน */}
          <Route
            path="/checkout/:bookingId"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <Checkout />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-bookings"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <MyBookings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <Notifications />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/owner"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={
              <div style={{ textAlign: 'center', padding: '5rem', color: '#a08050' }}>
                <div style={{ fontSize: '5rem' }}>🌙</div>
                <h2>404 - ไม่พบหน้านี้</h2>
              </div>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}