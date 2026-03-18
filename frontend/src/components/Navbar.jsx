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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (user) {
      api.get('/api/notifications')
        .then(res => setUnreadCount(res.data.unread_count || 0))
        .catch(() => {});
    }
  }, [user]);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const closeMenu = () => setMenuOpen(false);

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

  /* ปุ่มเล็กสำหรับ navbar — override min-height จาก CSS */
  const navBtnBase = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '32px',
    padding: '0 0.75rem',
    borderRadius: '7px',
    fontSize: '0.82rem',
    fontWeight: '500',
    cursor: 'pointer',
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    fontFamily: 'Sarabun, sans-serif',
    border: 'none',
  };
  const navBtnOutline = { ...navBtnBase, background: 'transparent', border: '1px solid #c9a227', color: '#c9a227' };
  const navBtnGold    = { ...navBtnBase, background: 'linear-gradient(135deg, #c9a227, #8b6914)', color: '#000', fontWeight: '600' };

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
          <span style={{ fontFamily: 'Cinzel, serif', fontSize: '1.1rem', color: '#c9a227', fontWeight: '700' }}>
            Fortune Booking
          </span>
        </Link>

        {/* ─── Desktop (>768px) ─── */}
        <div className="hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          {!user ? (
            <>
              <Link to="/login"    className="btn btn-outline" style={{ padding: '0.35rem 0.9rem' }}>เข้าสู่ระบบ</Link>
              <Link to="/register" className="btn btn-gold"    style={{ padding: '0.35rem 0.9rem' }}>สมัครสมาชิก</Link>
            </>
          ) : (
            <>
              <Link to="/notifications" style={{ position: 'relative', color: '#c9a227', textDecoration: 'none', fontSize: '1.2rem' }}>
                🔔
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: '-5px', right: '-8px',
                    background: '#e74c3c', color: 'white', borderRadius: '999px',
                    fontSize: '0.6rem', padding: '0 4px', minWidth: '16px', textAlign: 'center',
                  }}>{unreadCount}</span>
                )}
              </Link>
              {user.role && (
                <Link to={dashboardLink[user.role]} style={{ color: '#f0e6cc', textDecoration: 'none', fontSize: '0.9rem' }}>
                  {dashboardLabel[user.role]}
                </Link>
              )}
              {roleLabel[user.role] && (
                <span style={{
                  background: '#1a1a1a', border: `1px solid ${roleLabel[user.role].color}`,
                  color: roleLabel[user.role].color, borderRadius: '999px',
                  padding: '0.15rem 0.6rem', fontSize: '0.72rem', fontWeight: '600',
                }}>
                  {roleLabel[user.role].text}
                </span>
              )}
              <span style={{ color: '#a08050', fontSize: '0.85rem' }}>สวัสดี, {user.name}</span>
              <button onClick={handleLogout} className="btn btn-outline" style={{ padding: '0.25rem 0.7rem', fontSize: '0.82rem' }}>
                ออกจากระบบ
              </button>
            </>
          )}
        </div>

        {/* ─── Mobile (<768px) ─── */}
        <div className="show-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {!user ? (
            /* ยังไม่ login → ปุ่มตรงเลย */
            <>
              <Link to="/login"    style={navBtnOutline}>เข้าสู่ระบบ</Link>
              <Link to="/register" style={navBtnGold}>สมัครสมาชิก</Link>
            </>
          ) : (
            /* login แล้ว → ชื่อ + 🔔 + ☰ */
            <>
              {/* ชื่อ */}
              <span style={{
                color: '#c9a227', fontSize: '0.82rem', fontWeight: '600',
                maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {user.name}
              </span>

              {/* ปุ่มแจ้งเตือน — กล่องเดียวกับ hamburger */}
              <Link to="/notifications" onClick={closeMenu} style={{
                position: 'relative',
                width: '32px', height: '32px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'transparent',
                border: '1px solid #2a2a2a',
                borderRadius: '7px',
                textDecoration: 'none',
                fontSize: '1rem',
                lineHeight: 1,
                flexShrink: 0,
              }}>
                🔔
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: '-5px', right: '-5px',
                    background: '#e74c3c', color: 'white', borderRadius: '999px',
                    fontSize: '0.55rem', padding: '0 3px', minWidth: '14px',
                    textAlign: 'center', lineHeight: '14px', height: '14px',
                  }}>{unreadCount}</span>
                )}
              </Link>

              {/* Hamburger */}
              <button onClick={() => setMenuOpen(o => !o)} style={{
                width: '32px', height: '32px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'transparent',
                border: '1px solid #2a2a2a',
                borderRadius: '7px',
                color: '#c9a227',
                fontSize: '1rem',
                cursor: 'pointer',
                flexShrink: 0,
              }}>
                {menuOpen ? '✕' : '☰'}
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Mobile Dropdown */}
      {menuOpen && user && (
        <div className="show-mobile" style={{
          position: 'fixed',
          top: '60px', left: 0, right: 0,
          background: '#111111',
          borderBottom: '1px solid #2a2a2a',
          zIndex: 199,
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
        }}>
          {/* ชื่อ + role */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.6rem',
            padding: '0.5rem 0', borderBottom: '1px solid #2a2a2a', marginBottom: '0.2rem',
          }}>
            <span style={{ color: '#a08050', fontSize: '0.9rem' }}>สวัสดี, {user.name}</span>
            {roleLabel[user.role] && (
              <span style={{
                background: '#1a1a1a', border: `1px solid ${roleLabel[user.role].color}`,
                color: roleLabel[user.role].color, borderRadius: '999px',
                padding: '0.15rem 0.6rem', fontSize: '0.72rem', fontWeight: '600',
              }}>
                {roleLabel[user.role].text}
              </span>
            )}
          </div>

          {/* ลิงก์ dashboard */}
          {user.role && (
            <Link to={dashboardLink[user.role]} onClick={closeMenu} style={{
              color: '#f0e6cc', textDecoration: 'none',
              padding: '0.6rem 0.5rem', borderRadius: '8px',
              fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
            }}>
              {user.role === 'customer' ? '📅' : user.role === 'owner' ? '🏪' : '👑'} {dashboardLabel[user.role]}
            </Link>
          )}

          <button onClick={handleLogout} className="btn btn-outline"
            style={{ width: '100%', padding: '0.7rem', marginTop: '0.2rem' }}>
            ออกจากระบบ
          </button>
        </div>
      )}

      {/* Backdrop */}
      {menuOpen && user && (
        <div className="show-mobile" onClick={closeMenu} style={{
          position: 'fixed', inset: 0, top: '60px',
          background: 'rgba(0,0,0,0.4)', zIndex: 198,
        }} />
      )}
    </>
  );
}