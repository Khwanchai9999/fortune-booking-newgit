// ===================================================
// pages/MyBookings.jsx
// หน้าดูประวัติการจองของลูกค้า + ฟีเจอร์เลื่อนนัด
// ===================================================

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { startLineLink } from '../api/line';
import { TIME_ZONE } from '../utils/date';
import SlotFromDate from '../components/SlotFromDate';

const STATUS_LABELS = {
  pending:   { label: 'รอยืนยัน',   class: 'badge-pending' },
  confirmed: { label: 'ยืนยันแล้ว',  class: 'badge-confirmed' },
  canceled:  { label: 'ยกเลิกแล้ว', class: 'badge-canceled' },
  completed: { label: 'เสร็จสิ้น',   class: 'badge-completed' },
};

const PAYMENT_LABELS = {
  pending:  { label: 'รอชำระ',      class: 'badge-pending' },
  reviewing: { label: 'รอตรวจสลิป', class: 'badge-pending' },
  paid:     { label: 'ชำระแล้ว',    class: 'badge-paid' },
  failed:   { label: 'ล้มเหลว',     class: 'badge-failed' },
  refunded: { label: 'คืนเงินแล้ว', class: 'badge-refunded' },
};

export default function MyBookings() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelingId, setCancelingId] = useState(null);
  // State สำหรับ reschedule modal
  const [rescheduleBooking, setRescheduleBooking] = useState(null);

  useEffect(() => { fetchBookings(); }, []);

  const fetchBookings = async () => {
    try {
      const res = await api.get('/api/bookings/my');
      setBookings(res.data.bookings);
    } catch {
      setError('โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  // ยกเลิกการจอง
  const handleCancel = async (booking) => {
    const dateStr = new Date(booking.date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE,
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
    const timeStr = `${booking.start_time?.slice(0,5)} - ${booking.end_time?.slice(0,5)} น.`;

    if (!confirm(
      `ยืนยันยกเลิกการจอง?\n\n` +
      `🏪 ${booking.shop_name}\n` +
      `📅 ${dateStr}\n` +
      `🕐 ${timeStr}\n\n` +
      `⚠️ ระบบจะคืนช่วงเวลานี้กลับเพื่อให้ผู้อื่นจองได้`
    )) return;

    setCancelingId(booking.id);
    try {
      await api.patch(`/api/bookings/${booking.id}/status`, { status: 'canceled' });
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'ยกเลิกไม่สำเร็จ');
    } finally {
      setCancelingId(null);
    }
  };

  if (loading) return <div className="spinner" />;

  return (
    <div className="container page">
      <h1 className="page-title">การจองของฉัน</h1>
      <p className="page-subtitle">ประวัติการจองคิวดูดวงทั้งหมด</p>

      {user && !user.line_user_id && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.8rem',
          background: '#1a1000',
          border: '1px solid #c9a227',
          borderRadius: '8px',
          padding: '0.8rem 1rem',
          marginBottom: '1.5rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '1.2rem' }}>⚠️</span>
            <span style={{ color: '#f5d48e', fontSize: '0.9rem' }}>
              คุณยังไม่ได้เชื่อมบัญชี LINE — จะ<strong>ไม่ได้รับแจ้งเตือน</strong>ก่อนถึงเวลานัด
            </span>
          </div>
          <button
            type="button"
            onClick={startLineLink}
            className="btn btn-gold"
            style={{ padding: '0.35rem 1rem', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
          >
            เชื่อม LINE
          </button>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {bookings.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: '#a08050' }}>
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>📅</div>
          <p style={{ marginBottom: '1rem' }}>ยังไม่มีการจอง</p>
          <Link to="/" className="btn btn-gold">จองคิวเลย</Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {bookings.map(booking => (
            <BookingCard
              key={booking.id}
              booking={booking}
              canceling={cancelingId === booking.id}
              onCancel={() => handleCancel(booking)}
              onReschedule={() => setRescheduleBooking(booking)}
            />
          ))}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleBooking && (
        <RescheduleModal
          booking={rescheduleBooking}
          onClose={() => setRescheduleBooking(null)}
          onSuccess={() => {
            setRescheduleBooking(null);
            fetchBookings();
          }}
        />
      )}
    </div>
  );
}

// ===================================================
// Modal เลื่อนนัด
// ===================================================
function RescheduleModal({ booking, onClose, onSuccess }) {
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [slotFrom, setSlotFrom] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // โหลด time_slots ที่ยังว่างอยู่ของร้านนี้
  useEffect(() => {
    let current = true; // เปลี่ยนวันเร็วๆ ให้ใช้เฉพาะผลของวันล่าสุด
    const fetchSlots = async () => {
      setLoading(true);
      setSelectedSlotId('');
      setError('');
      try {
        const res = await api.get(`/api/slots/${booking.shop_id}`, { params: { from: slotFrom || undefined } });
        if (!current) return;
        // กรองเฉพาะ slot ที่ยังไม่ถูกจอง และไม่ใช่ slot ปัจจุบัน
        const free = (res.data.slots || []).filter(
          s => !s.is_booked && Number(s.id) !== Number(booking.slot_id)
        );
        setAvailableSlots(free);
      } catch {
        if (current) setError('โหลดช่วงเวลาว่างไม่สำเร็จ');
      } finally {
        if (current) setLoading(false);
      }
    };
    fetchSlots();
    return () => { current = false; };
  }, [booking.shop_id, booking.slot_id, slotFrom]);

  const handleSubmit = async () => {
    if (!selectedSlotId) {
      setError('กรุณาเลือกช่วงเวลาใหม่');
      return;
    }

    const slot = availableSlots.find(s => Number(s.id) === Number(selectedSlotId));
    const dateStr = slot ? new Date(slot.date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE,
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    }) : '';
    const timeStr = slot ? `${slot.start_time?.slice(0,5)} - ${slot.end_time?.slice(0,5)} น.` : '';

    if (!confirm(
      `ยืนยันเลื่อนนัด?\n\n` +
      `🏪 ${booking.shop_name}\n` +
      `📅 วันใหม่: ${dateStr}\n` +
      `🕐 เวลาใหม่: ${timeStr}\n\n` +
      `⚠️ ช่วงเวลาเดิมจะถูกคืนกลับให้ผู้อื่นจองได้`
    )) return;

    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/api/bookings/${booking.id}/reschedule`, {
        new_slot_id: Number(selectedSlotId)
      });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'เลื่อนนัดไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSubmitting(false);
    }
  };

  // จัดกลุ่ม slots ตามวันที่
  const slotsByDate = availableSlots.reduce((acc, slot) => {
    const d = slot.date;
    if (!acc[d]) acc[d] = [];
    acc[d].push(slot);
    return acc;
  }, {});

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem',
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: '#1a1100',
        border: '1px solid #c9a227',
        borderRadius: '12px',
        width: '100%', maxWidth: '480px',
        maxHeight: '80vh',
        display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '1rem 1.2rem',
          borderBottom: '1px solid #2a2000',
        }}>
          <div>
            <h3 style={{ margin: 0, color: '#f5d48e' }}>📅 เลื่อนนัด</h3>
            <p style={{ margin: '0.2rem 0 0', color: '#a08050', fontSize: '0.82rem' }}>
              {booking.shop_name}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', color: '#a08050',
              fontSize: '1.4rem', cursor: 'pointer', lineHeight: 1,
            }}
          >×</button>
        </div>

        {/* Current booking info */}
        <div style={{
          padding: '0.8rem 1.2rem',
          background: '#111',
          borderBottom: '1px solid #2a2000',
          fontSize: '0.82rem', color: '#a08050',
        }}>
          <strong style={{ color: '#f0e6cc' }}>นัดเดิม:</strong>{' '}
          {new Date(booking.date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}{' '}
          เวลา {booking.start_time?.slice(0,5)} - {booking.end_time?.slice(0,5)} น.
        </div>

        {/* Slots list */}
        <div style={{ overflowY: 'auto', padding: '1rem 1.2rem', flex: 1 }}>
          <SlotFromDate value={slotFrom} onChange={setSlotFrom} />
          {loading && (
            <div style={{ textAlign: 'center', color: '#a08050', padding: '2rem' }}>
              ⏳ กำลังโหลดช่วงเวลาว่าง...
            </div>
          )}

          {!loading && availableSlots.length === 0 && (
            <div style={{ textAlign: 'center', color: '#a08050', padding: '2rem' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>😔</div>
              ไม่มีช่วงเวลาว่างสำหรับร้านนี้ในขณะนี้
            </div>
          )}

          {!loading && availableSlots.length > 0 && (
            <div>
              <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '0.8rem' }}>
                เลือกช่วงเวลาใหม่ที่ต้องการ:
              </p>
              {Object.entries(slotsByDate).sort(([a], [b]) => a.localeCompare(b)).map(([date, slots]) => (
                <div key={date} style={{ marginBottom: '1rem' }}>
                  <p style={{
                    color: '#f5d48e', fontSize: '0.82rem', fontWeight: '600',
                    marginBottom: '0.4rem',
                  }}>
                    📅 {new Date(date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE,
                      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                    })}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {slots.sort((a, b) => a.start_time.localeCompare(b.start_time)).map(slot => (
                      <button
                        key={slot.id}
                        onClick={() => setSelectedSlotId(slot.id)}
                        style={{
                          padding: '0.4rem 0.9rem',
                          borderRadius: '20px',
                          border: `1px solid ${Number(selectedSlotId) === Number(slot.id) ? '#c9a227' : '#333'}`,
                          background: Number(selectedSlotId) === Number(slot.id) ? '#2a1f00' : '#111',
                          color: Number(selectedSlotId) === Number(slot.id) ? '#f5d48e' : '#a08050',
                          cursor: 'pointer',
                          fontSize: '0.82rem',
                          transition: 'all 0.15s',
                        }}
                      >
                        {slot.start_time.slice(0,5)} - {slot.end_time.slice(0,5)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div style={{
              marginTop: '0.8rem',
              padding: '0.6rem 0.8rem',
              background: '#1a0000',
              border: '1px solid #5a1a1a',
              borderRadius: '6px',
              color: '#e74c3c',
              fontSize: '0.82rem',
            }}>
              ⚠️ {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '0.8rem 1.2rem',
          borderTop: '1px solid #2a2000',
          display: 'flex', gap: '0.6rem', justifyContent: 'flex-end',
        }}>
          <button
            onClick={onClose}
            className="btn"
            style={{ background: '#222', color: '#a08050', border: '1px solid #333' }}
            disabled={submitting}
          >
            ยกเลิก
          </button>
          <button
            onClick={handleSubmit}
            className="btn btn-gold"
            disabled={submitting || !selectedSlotId || loading}
          >
            {submitting ? '⏳ กำลังเลื่อนนัด...' : '✅ ยืนยันเลื่อนนัด'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ===== Component แสดงข้อมูลติดต่อร้าน =====
function ContactInfo({ booking }) {
  const [copied, setCopied] = useState(false);

  const copyText = `สวัสดีครับ/ค่ะ ผม/หนู ${booking.customer_name || ''} จองคิว #${booking.id} วันที่ ${new Date(booking.date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE })} เวลา ${booking.start_time?.slice(0,5)} น. ครับ/ค่ะ`;

  const handleCopy = () => {
    navigator.clipboard.writeText(copyText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div style={{
      marginTop: '0.8rem',
      padding: '0.8rem 1rem',
      background: '#0d1a0d',
      border: '1px solid #1a4a1a',
      borderRadius: '8px',
    }}>
      <p style={{ color: '#4caf50', fontSize: '0.82rem', marginBottom: '0.6rem', fontWeight: '600' }}>
        ✅ การจองยืนยันแล้ว — ติดต่อร้านได้เลย
      </p>

      <div style={{ display: 'grid', gap: '0.4rem', marginBottom: '0.8rem' }}>
        {booking.line_contact_url && (
          <a href={booking.line_contact_url} target="_blank" rel="noopener noreferrer"
            className="btn btn-gold"
            style={{ padding: '0.4rem 1rem', fontSize: '0.82rem', textAlign: 'center' }}>
            💬 ติดต่อทาง LINE ของร้าน
          </a>
        )}
        {booking.line_id && (
          <span style={{ color: '#f0e6cc', fontSize: '0.82rem' }}>LINE ID: <strong>{booking.line_id}</strong></span>
        )}
        {booking.contact_phone && (
          <span style={{ color: '#f0e6cc', fontSize: '0.82rem' }}>📞 {booking.contact_phone}</span>
        )}
        {booking.contact_note && (
          <span style={{ color: '#a08050', fontSize: '0.80rem' }}>📌 {booking.contact_note}</span>
        )}
      </div>

      <button
        onClick={handleCopy}
        style={{
          width: '100%',
          background: copied ? '#1a3a1a' : '#111',
          border: `1px solid ${copied ? '#4caf50' : '#2a2a2a'}`,
          color: copied ? '#4caf50' : '#a08050',
          borderRadius: '6px',
          padding: '0.4rem 0.8rem',
          fontSize: '0.80rem',
          cursor: 'pointer',
          transition: 'all 0.2s',
        }}
      >
        {copied ? '✅ คัดลอกแล้ว!' : '📋 Copy ข้อความแจ้งร้าน'}
      </button>
    </div>
  );
}

function BookingCard({ booking, onCancel, canceling, onReschedule }) {
  const status = STATUS_LABELS[booking.status] || { label: booking.status, class: '' };
  const payStatus = PAYMENT_LABELS[booking.payment_status] || { label: '-', class: '' };

  const canCancel = ['pending', 'confirmed'].includes(booking.status);
  // เลื่อนนัดได้เมื่อ pending หรือ confirmed เท่านั้น
  const canReschedule = ['pending', 'confirmed'].includes(booking.status);

  return (
    <div className="card" style={{
      borderColor: booking.status === 'canceled' ? '#333' : undefined,
      opacity: booking.status === 'canceled' ? 0.6 : 1,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>

        {/* ข้อมูลการจอง */}
        <div>
          <h3 style={{ marginBottom: '0.3rem' }}>{booking.shop_name}</h3>
          <p style={{ color: '#a08050', fontSize: '0.85rem' }}>{booking.category}</p>

          <div style={{ display: 'grid', gap: '0.3rem', marginTop: '0.8rem' }}>
            <span style={{ color: '#f0e6cc', fontSize: '0.9rem' }}>
              📅 {new Date(booking.date).toLocaleDateString('th-TH', { timeZone: TIME_ZONE,
                weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
              })}
            </span>
            <span style={{ color: '#f0e6cc', fontSize: '0.9rem' }}>
              🕐 {booking.start_time?.slice(0,5)} - {booking.end_time?.slice(0,5)} น.
            </span>
            <span style={{ color: '#f5d48e', fontSize: '0.9rem', fontWeight: '600' }}>
              💰 ฿{Number(booking.amount).toLocaleString()}
            </span>
          </div>
        </div>

        {/* สถานะ + ปุ่ม */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
          <span className={`badge ${status.class}`}>{status.label}</span>
          <span className={`badge ${payStatus.class}`}>{payStatus.label}</span>

          {/* ปุ่มชำระเงิน */}
          {booking.payment_status === 'pending' && booking.status !== 'canceled' && (
            <Link
              to={`/checkout/${booking.id}`}
              state={{
                booking,
                shop: { name: booking.shop_name, price: booking.amount, bank_name: booking.bank_name, bank_account: booking.bank_account, bank_account_name: booking.bank_account_name },
                slot: { date: booking.date, start_time: booking.start_time, end_time: booking.end_time }
              }}
              className="btn btn-gold"
              style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}
            >
              ชำระเงิน
            </Link>
          )}

          {/* ปุ่มเลื่อนนัด */}
          {canReschedule && (
            <button
              onClick={onReschedule}
              className="btn"
              style={{
                padding: '0.3rem 0.8rem',
                fontSize: '0.8rem',
                background: '#1a1500',
                border: '1px solid #c9a227',
                color: '#f5d48e',
              }}
            >
              📅 เลื่อนนัด
            </button>
          )}

          {/* ปุ่มยกเลิก */}
          {canCancel && (
            <button
              onClick={onCancel}
              disabled={canceling}
              className="btn btn-danger"
              style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}
            >
              {canceling ? '⏳ กำลังยกเลิก...' : '❌ ยกเลิก'}
            </button>
          )}
        </div>
      </div>

      {/* หมายเหตุ */}
      {booking.note && (
        <div style={{
          marginTop: '0.8rem', padding: '0.5rem 0.8rem',
          background: '#111', borderRadius: '6px',
          fontSize: '0.85rem', color: '#a08050'
        }}>
          📝 {booking.note}
        </div>
      )}

      {/* ข้อมูลติดต่อร้าน */}
      {['confirmed', 'completed'].includes(booking.status) &&
       (booking.line_contact_url || booking.line_id || booking.contact_phone || booking.contact_note) && (
        <ContactInfo booking={booking} />
      )}

      {/* แสดงข้อความเมื่อยกเลิกแล้ว */}
      {booking.status === 'canceled' && (
        <div style={{
          marginTop: '0.8rem', padding: '0.5rem 0.8rem',
          background: '#1a0000', borderRadius: '6px',
          fontSize: '0.8rem', color: '#e74c3c', textAlign: 'center'
        }}>
          ❌ การจองนี้ถูกยกเลิกแล้ว — ช่วงเวลาถูกคืนกลับสู่ระบบ
        </div>
      )}
    </div>
  );
}