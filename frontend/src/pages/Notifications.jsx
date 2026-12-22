// ===================================================
// pages/Notifications.jsx
// หน้าดูการแจ้งเตือนทั้งหมด
// ===================================================

import { useState, useEffect } from 'react';
import api from '../api/axios';
import { TIME_ZONE } from '../utils/date';

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/api/notifications');
      setNotifications(res.data.notifications);
    } catch { }
    finally { setLoading(false); }
  };

  const markAllRead = async () => {
    await api.patch('/api/notifications/read-all');
    fetchNotifications();
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="container page" style={{ maxWidth: '700px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1 className="page-title" style={{ marginBottom: 0 }}>การแจ้งเตือน 🔔</h1>
        <button onClick={markAllRead} className="btn btn-outline" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}>
          อ่านทั้งหมด
        </button>
      </div>

      {notifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: '#a08050' }}>
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🔔</div>
          <p>ยังไม่มีการแจ้งเตือน</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {notifications.map(n => (
            <div key={n.id} className="card" style={{
              borderColor: n.is_read ? '#2a2a2a' : '#c9a227',
              background: n.is_read ? '#1a1a1a' : '#1a1000',
              padding: '1rem',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <p style={{ color: n.is_read ? '#a08050' : '#f0e6cc' }}>{n.message}</p>
                {!n.is_read && (
                  <span style={{
                    width: '8px', height: '8px',
                    background: '#c9a227',
                    borderRadius: '50%',
                    flexShrink: 0,
                    marginLeft: '0.5rem',
                    marginTop: '0.3rem',
                  }} />
                )}
              </div>
              <p style={{ color: '#555', fontSize: '0.75rem', marginTop: '0.3rem' }}>
                {new Date(n.created_at).toLocaleString('th-TH', { timeZone: TIME_ZONE })}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
