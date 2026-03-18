// ===================================================
// components/Navbar.jsx
// ===================================================

import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (user) {
      api.get('/api/notifications')
        .then(res => setUnreadCount(res.data.unread_count || 0))
        .catch(() => {});
    }
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // แสดง role เป็นภาษาไทย
  const roleLabel = {
    customer: { text: '👤 ลูกค้า',        color: '#22c55e' },
    owner:    { text: '🏪 เจ้าของร้าน',   color: '#f59e0b' },
    admin:    { text: '👑 แอดมิน',         color: '#e74c3c' },
  };

  return (
    <nav style={{
      background: 'linear-gradient(135deg, #111111, #1a1a1a)',
      borderBottom: '1px solid #2a2a2a',
      padding: '0 1.5rem',
      height: '70px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>

      {/* โลโก้ */}
      <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span style={{ fontSize: '1.5rem' }}>🔮</span>
        <span style={{ fontFamily: 'Cinzel, serif', fontSize: '1.2rem', color: '#c9a227', fontWeight: '700' }}>
          Fortune Booking
        </span>
      </Link>

      {/* เมนู */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>

        {/* ไม่ได้ล็อกอิน */}
        {!user && (
          <>
            <Link to="/login" className="btn btn-outline" style={{ padding: '0.4rem 1rem' }}>
              เข้าสู่ระบบ
            </Link>
            <Link to="/register" className="btn btn-gold" style={{ padding: '0.4rem 1rem' }}>
              สมัครสมาชิก
            </Link>
          </>
        )}

        {/* ล็อกอินแล้ว */}
        {user && (
          <>
            {/* ปุ่มแจ้งเตือน */}
            <Link to="/notifications" style={{
              position: 'relative', color: '#c9a227',
              textDecoration: 'none', fontSize: '1.3rem',
            }}>
              🔔
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: '-5px', right: '-8px',
                  background: '#e74c3c', color: 'white', borderRadius: '999px',
                  fontSize: '0.65rem', padding: '0 5px', minWidth: '18px', textAlign: 'center',
                }}>
                  {unreadCount}
                </span>
              )}
              {/* จุดส้ม: ยังไม่เชื่อม LINE (แสดงเฉพาะ customer และไม่มี unread อื่น) */}
              {user.role === 'customer' && !user.line_user_id && unreadCount === 0 && (
                <span style={{
                  position: 'absolute', top: '-3px', right: '-5px',
                  width: '8px', height: '8px',
                  background: '#f59e0b', borderRadius: '50%',
                  border: '1px solid #0a0a0a',
                }} title="ยังไม่ได้เชื่อม LINE" />
              )}
            </Link>

            {/* เมนูตาม role */}
            {user.role === 'customer' && (
              <Link to="/my-bookings" style={{ color: '#f0e6cc', textDecoration: 'none', fontSize: '0.9rem' }}>
                การจองของฉัน
              </Link>
            )}
            {user.role === 'owner' && (
              <Link to="/dashboard/owner" style={{ color: '#f0e6cc', textDecoration: 'none', fontSize: '0.9rem' }}>
                จัดการร้าน
              </Link>
            )}
            {user.role === 'admin' && (
              <Link to="/dashboard/admin" style={{ color: '#f0e6cc', textDecoration: 'none', fontSize: '0.9rem' }}>
                Admin
              </Link>
            )}

            {/* Badge แสดง role */}
            {roleLabel[user.role] && (
              <span style={{
                background: '#1a1a1a',
                border: `1px solid ${roleLabel[user.role].color}`,
                color: roleLabel[user.role].color,
                borderRadius: '999px',
                padding: '0.2rem 0.7rem',
                fontSize: '0.75rem',
                fontWeight: '600',
              }}>
                {roleLabel[user.role].text}
              </span>
            )}

            {/* ชื่อ user */}
            <span style={{ color: '#a08050', fontSize: '0.9rem' }}>
              สวัสดี, {user.name}
            </span>

            <button onClick={handleLogout} className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.85rem' }}>
              ออกจากระบบ
            </button>
          </>
        )}
      </div>
    </nav>
  );
}