// ===================================================
// pages/ShopDetail.jsx
// ===================================================

import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { todayBangkok } from '../utils/date';

export default function ShopDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [shop, setShop] = useState(null);
  const [slots, setSlots] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [note, setNote] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState(60);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { fetchShop(); }, [id]);
  useEffect(() => { if (selectedDate) fetchSlots(); }, [selectedDate]);

  const fetchShop = async () => {
    try {
      const res = await api.get(`/api/shops/${id}`);
      setShop(res.data.shop);
    } catch {
      setError('ไม่พบร้านนี้');
    } finally {
      setLoading(false);
    }
  };

  const fetchSlots = async () => {
    try {
      const res = await api.get(`/api/slots/${id}`, { params: { date: selectedDate } });
      setSlots(res.data.slots);
      setSelectedSlot(null);
    } catch {
      setError('โหลดเวลาไม่สำเร็จ');
    }
  };

  const handleBook = async () => {
    if (!user) return navigate('/login');
    if (!selectedSlot) return setError('กรุณาเลือกช่วงเวลา');
    setBooking(true);
    setError('');
    try {
      const res = await api.post('/api/bookings', {
        shop_id: id, slot_id: selectedSlot.id, note,
        customer_reminder_minutes: reminderMinutes,
      });
      const slotForCheckout = {
        ...selectedSlot,
        date: selectedSlot.date ? String(selectedSlot.date).slice(0, 10) : selectedDate,
      };
      navigate(`/checkout/${res.data.booking.id}`, {
        state: { booking: res.data.booking, shop: { ...shop, ...res.data.bank }, slot: slotForCheckout }
      });
    } catch (err) {
      setError(err.response?.data?.message || 'จองไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBooking(false);
    }
  };

  const today = todayBangkok();

  if (loading) return <div className="spinner" />;
  if (!shop) return <div className="container page"><div className="alert alert-error">{error}</div></div>;

  // ── Theme ──
  const theme = {
    primary: shop.theme_primary  || '#c9a227',
    bgColor: shop.theme_bg_color || '#0a0a0a',
    bgImage: shop.theme_bg_image || null,
    banner:  shop.banner_url     || null,
    welcome: shop.welcome_text   || null,
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: theme.bgImage
        ? `url(${theme.bgImage}) center/cover fixed`
        : theme.bgColor,
    }}>
      <div className="container page">

        {/* Banner */}
        {theme.banner && (
          <div style={{ width: '100%', maxHeight: '220px', overflow: 'hidden', borderRadius: '12px', marginBottom: '1.5rem' }}>
            <img src={theme.banner} alt="banner" style={{ width: '100%', objectFit: 'cover', maxHeight: '220px' }} />
          </div>
        )}

        {/* Welcome text */}
        {theme.welcome && (
          <div style={{
            background: 'rgba(0,0,0,0.5)',
            border: `1px solid ${theme.primary}`,
            borderRadius: '8px', padding: '0.75rem 1rem',
            marginBottom: '1.5rem', color: '#f0e6cc',
            fontSize: '0.95rem', textAlign: 'center',
          }}>
            {theme.welcome}
          </div>
        )}

        {/* ข้อมูลร้าน */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: '1.5rem', marginBottom: '2rem',
        }}>
          {/* รูปร้าน */}
          <div style={{
            height: '300px', borderRadius: '12px', overflow: 'hidden',
            background: 'linear-gradient(135deg, #1a1000, #2a1a00)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {shop.image_url ? (
              <img
                src={shop.image_url.startsWith('http') ? shop.image_url : `${import.meta.env.VITE_API_URL}${shop.image_url}`}
                alt={shop.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <span style={{ fontSize: '6rem' }}>🔮</span>
            )}
          </div>

          {/* รายละเอียด */}
          <div>
            <span style={{ color: theme.primary, fontSize: '0.85rem' }}>{shop.category}</span>
            <h1 className="page-title" style={{ marginTop: '0.3rem', color: theme.primary }}>{shop.name}</h1>
            <p style={{ color: '#a08050', margin: '0.5rem 0 1rem' }}>โดย {shop.owner_name}</p>
            <p style={{ color: '#f0e6cc', lineHeight: 1.7, marginBottom: '1.5rem' }}>{shop.description}</p>

            <div style={{
              background: 'rgba(0,0,0,0.4)',
              border: `1px solid ${theme.primary}33`,
              borderRadius: '8px', padding: '1rem', display: 'inline-block',
            }}>
              <span style={{ color: '#a08050', fontSize: '0.85rem' }}>ราคา</span>
              <div style={{ color: '#f5d48e', fontSize: '1.8rem', fontWeight: '700' }}>
                ฿{Number(shop.price).toLocaleString()}
              </div>
              <span style={{ color: '#a08050', fontSize: '0.8rem' }}>ต่อครั้ง</span>
            </div>

            {(shop.line_contact_url || shop.line_id || shop.contact_phone || shop.contact_note) && (
              <div style={{ marginTop: '1.2rem', background: 'rgba(0,0,0,0.4)', border: '1px solid #2a2a2a', borderRadius: '8px', padding: '0.8rem 1rem', display: 'grid', gap: '0.5rem' }}>
                <p style={{ color: theme.primary, fontSize: '0.8rem', marginBottom: '0.2rem' }}>💬 ติดต่อร้าน</p>
                {shop.line_contact_url && (
                  <a href={shop.line_contact_url} target="_blank" rel="noopener noreferrer"
                    className="btn btn-gold" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', textAlign: 'center', display: 'inline-block', background: theme.primary }}>
                    💬 ติดต่อทาง LINE
                  </a>
                )}
                {shop.line_id && <span style={{ color: '#f0e6cc', fontSize: '0.85rem' }}>LINE ID: <strong>{shop.line_id}</strong></span>}
                {shop.contact_phone && <span style={{ color: '#f0e6cc', fontSize: '0.85rem' }}>📞 {shop.contact_phone}</span>}
                {shop.contact_note && <span style={{ color: '#a08050', fontSize: '0.82rem' }}>📌 {shop.contact_note}</span>}
              </div>
            )}
          </div>
        </div>

        <hr style={{ border: 'none', height: '1px', background: `linear-gradient(90deg, transparent, ${theme.primary}, transparent)`, margin: '1.5rem 0' }} />

        <h2 style={{ marginBottom: '1.5rem', color: theme.primary }}>เลือกวันและเวลา</h2>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="form-group" style={{ maxWidth: '300px' }}>
          <label className="form-label">เลือกวันที่</label>
          <input type="date" className="form-input" min={today} value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)} />
        </div>

        {selectedDate && (
          <div style={{ marginBottom: '1.5rem' }}>
            <p style={{ color: '#a08050', marginBottom: '1rem', fontSize: '0.9rem' }}>
              เลือกช่วงเวลา ({slots.length} ช่วงที่ว่าง)
            </p>
            {slots.length === 0 ? (
              <p style={{ color: '#a08050' }}>ไม่มีช่วงเวลาว่างในวันนี้</p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {slots.map(slot => (
                  <button key={slot.id} onClick={() => setSelectedSlot(slot)} className="btn"
                    style={{
                      padding: '0.5rem 1rem',
                      background: selectedSlot?.id === slot.id ? theme.primary : '#1a1a1a',
                      color: selectedSlot?.id === slot.id ? '#000' : '#f0e6cc',
                      border: `1px solid ${selectedSlot?.id === slot.id ? theme.primary : '#2a2a2a'}`,
                      fontSize: '0.9rem',
                    }}>
                    {slot.start_time.slice(0, 5)} - {slot.end_time.slice(0, 5)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {selectedSlot && (
          <div className="form-group" style={{ maxWidth: '500px' }}>
            <label className="form-label">คำถามหรือหมายเหตุ (ไม่บังคับ)</label>
            <textarea className="form-input" rows="3"
              placeholder="เช่น ต้องการถามเรื่องความรัก, การงาน..."
              value={note} onChange={(e) => setNote(e.target.value)} style={{ resize: 'vertical' }} />
          </div>
        )}

        {selectedSlot && user && (
          <div className="form-group" style={{ maxWidth: '500px' }}>
            <label className="form-label">⏰ แจ้งเตือนล่วงหน้า</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
              {[15, 30, 60, 120, 180, 1440].map(m => (
                <button key={m} type="button" onClick={() => setReminderMinutes(m)} className="btn"
                  style={{
                    padding: '0.3rem 0.8rem', fontSize: '0.8rem',
                    background: reminderMinutes === m ? theme.primary : '#1a1a1a',
                    color: reminderMinutes === m ? '#000' : '#f0e6cc',
                    border: `1px solid ${reminderMinutes === m ? theme.primary : '#2a2a2a'}`,
                  }}>
                  {m < 60 ? `${m} นาที` : m === 1440 ? '1 วัน' : `${m / 60} ชม.`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input type="number" className="form-input" min="1" max="1440" value={reminderMinutes}
                onChange={(e) => { const v = parseInt(e.target.value); if (!isNaN(v) && v >= 1 && v <= 1440) setReminderMinutes(v); }}
                style={{ maxWidth: '100px' }} />
              <span style={{ color: '#a08050', fontSize: '0.9rem' }}>นาทีก่อนถึงเวลานัด</span>
            </div>
          </div>
        )}

        {!user ? (
          <div className="alert" style={{ background: '#1a1000', border: `1px solid ${theme.primary}`, color: theme.primary }}>
            กรุณา <Link to="/login" style={{ color: '#f5d48e' }}>เข้าสู่ระบบ</Link> เพื่อจองคิว
          </div>
        ) : (
          <button onClick={handleBook} className="btn"
            style={{ padding: '0.8rem 2rem', fontSize: '1rem', background: theme.primary, color: '#000', fontWeight: '600', borderRadius: '8px' }}
            disabled={!selectedSlot || booking}>
            {booking ? 'กำลังจอง...' : '🔮 จองเลย'}
          </button>
        )}

      </div>
    </div>
  );
}