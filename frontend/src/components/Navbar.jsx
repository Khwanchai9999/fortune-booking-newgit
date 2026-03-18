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

  const roleLabel = {
    customer: { text: '👤 ลูกค้า',      color: '#22c55e' },
    owner:    { text: '🏪 เจ้าของร้าน', color: '#f59e0b' },
    admin:    { text: '👑 แอดมิน',       color: '#e74c3c' },
  };

  const dashboardLink = {
    customer: '/my-bookings',
    owner:    '/dashboard/owner',
    admin:    '/dashboard/admin',
  };
  const dashboardLabel = {
    customer: 'การจองของฉัน',
    owner:    'จัดการร้าน',
    admin:    'Admin',
  };

  return (
    <>
      <nav style={{
        background: 'linear-gradient(135deg, #111111, #1a1a1a)',
        borderBottom: '1px solid #2a2a2a',
        padding: '0 1rem',
        height: '60px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 200,
      }}>

        {/* โลโก้ */}
        <Link to="/" onClick={closeMenu}
          style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '1.4rem' }}>🔮</span>
          {/* ซ่อนข้อความ logo บนจอเล็กมาก */}
          <span className="hide-mobile" style={{
            fontFamily: 'Cinzel, serif', fontSize: '1.1rem', color: '#c9a227', fontWeight: '700'
          }}>
            Fortune Booking
          </span>
        </Link>

        {/* Desktop menu (>768px) */}
        <div className="hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          {!user ? (
            <>
              <Link to="/login"    className="btn btn-outline" style={{ padding: '0.35rem 0.9rem' }}>เข้าสู่ระบบ</Link>
              <Link to="/register" className="btn btn-gold"    style={{ padding: '0.35rem 0.9rem' }}>สมัครสมาชิก</Link>
            </>
          ) : (
            <>
              {/* แจ้งเตือน */}
              <Link to="/notifications" style={{ position: 'relative', color: '#c9a227', textDecoration: 'none', fontSize: '1.2rem' }}>
                🔔
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: '-5px', right: '-8px',
                    background: '#e74c3c', color: 'white', borderRadius: '999px',
                    fontSize: '0.6rem', padding: '0 4px', minWidth: '16px', textAlign: 'center',
                  }}>{unreadCount}</span>
                )}
                {user.role === 'customer' && !user.line_user_id && unreadCount === 0 && (
                  <span style={{
                    position: 'absolute', top: '-3px', right: '-5px',
                    width: '8px', height: '8px', background: '#f59e0b',
                    borderRadius: '50%', border: '1px solid #0a0a0a',
                  }} title="ยังไม่ได้เชื่อม LINE" />
                )}
              </Link>

              {/* เมนูหลัก */}
              {user.role && (
                <Link to={dashboardLink[user.role]}
                  style={{ color: '#f0e6cc', textDecoration: 'none', fontSize: '0.9rem' }}>
                  {dashboardLabel[user.role]}
                </Link>
              )}

              {/* Role badge */}
              {roleLabel[user.role] && (
                <span style={{
                  background: '#1a1a1a',
                  border: `1px solid ${roleLabel[user.role].color}`,
                  color: roleLabel[user.role].color,
                  borderRadius: '999px',
                  padding: '0.15rem 0.6rem',
                  fontSize: '0.72rem', fontWeight: '600',
                }}>
                  {roleLabel[user.role].text}
                </span>
              )}

              {/* ชื่อ */}
              <span style={{ color: '#a08050', fontSize: '0.85rem' }}>สวัสดี, {user.name}</span>

              <button onClick={handleLogout} className="btn btn-outline"
                style={{ padding: '0.25rem 0.7rem', fontSize: '0.82rem' }}>
                ออกจากระบบ
              </button>
            </>
          )}
        </div>

        {/* Mobile right side — ปุ่มออกมาตรงๆ ไม่ต้องเปิดเมนู */}
        <div className="show-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {!user ? (
            <>
              <Link to="/login"    className="btn btn-outline" style={{ padding: '0.3rem 0.7rem', fontSize: '0.82rem' }}>เข้าสู่ระบบ</Link>
              <Link to="/register" className="btn btn-gold"    style={{ padding: '0.3rem 0.7rem', fontSize: '0.82rem' }}>สมัครสมาชิก</Link>
            </>
          ) : (
            <>
              {/* แจ้งเตือน */}
              <Link to="/notifications"
                style={{ position: 'relative', color: '#c9a227', textDecoration: 'none', fontSize: '1.25rem', lineHeight: 1, padding: '0.2rem' }}>
                🔔
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: '-2px', right: '-4px',
                    background: '#e74c3c', color: 'white', borderRadius: '999px',
                    fontSize: '0.58rem', padding: '0 4px', minWidth: '15px', textAlign: 'center',
                  }}>{unreadCount}</span>
                )}
              </Link>

              {/* ปุ่มเมนูหลัก */}
              {user.role && (
                <Link to={dashboardLink[user.role]}
                  className="btn btn-outline"
                  style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                  {dashboardLabel[user.role]}
                </Link>
              )}

              {/* ออกจากระบบ */}
              <button onClick={handleLogout} className="btn btn-danger"
                style={{ padding: '0.3rem 0.6rem', fontSize: '0.78rem' }}>
                ออก
              </button>
            </>
          )}
        </div>
      </nav>
    </>
  );
}