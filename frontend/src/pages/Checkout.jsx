// ===================================================
// pages/Checkout.jsx
// หน้าชำระเงิน - สลิป หรือ บัตรเครดิตจำลอง
// ===================================================

import { useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { startLineLink } from '../api/line';

// บัตรจำลองแสดงเฉพาะตอนพัฒนา production ปิดเสมอ
const CARD_ENABLED = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_CARD === 'true';

export default function Checkout() {
  const { user } = useAuth();
  const { bookingId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const { booking, shop, slot } = location.state || {};

  // วิธีชำระเงิน: 'slip' หรือ 'card'
  const [payMethod, setPayMethod] = useState('slip');

  // Slip state
  const [slip, setSlip] = useState(null);
  const [preview, setPreview] = useState('');

  // Card state
  const [cardForm, setCardForm] = useState({
    card_number: '',
    card_name: '',
    expiry: '',
    cvv: '',
  });

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // จัดรูปแบบเลขบัตร เช่น 1234 5678 9012 3456
  const formatCardNumber = (val) => {
    return val.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
  };

  // จัดรูปแบบวันหมดอายุ เช่น 12/26
  const formatExpiry = (val) => {
    const clean = val.replace(/\D/g, '').slice(0, 4);
    if (clean.length >= 3) return clean.slice(0, 2) + '/' + clean.slice(2);
    return clean;
  };

  // เลือกไฟล์สลิป
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return setError('กรุณาเลือกไฟล์รูปภาพ (.jpg, .png, .webp)');
    }
    if (file.size > 5 * 1024 * 1024) {
      return setError('ไฟล์ใหญ่เกินไป (สูงสุด 5MB)');
    }
    setSlip(file);
    setError('');
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result);
    reader.readAsDataURL(file);
  };

  // ชำระด้วยสลิป
  const handleSlipUpload = async () => {
    if (!slip) return setError('กรุณาเลือกไฟล์สลิป');
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('slip', slip);
      await api.post(`/api/payments/${bookingId}/slip`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSuccess(true);
      setTimeout(() => navigate('/my-bookings'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'อัปโหลดไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setUploading(false);
    }
  };

  // ชำระด้วยบัตร
  const handleCardPayment = async () => {
    const { card_number, card_name, expiry, cvv } = cardForm;
    if (!card_number || !card_name || !expiry || !cvv) {
      return setError('กรุณากรอกข้อมูลบัตรให้ครบ');
    }
    setUploading(true);
    setError('');
    try {
      await api.post(`/api/payments/${bookingId}/card`, {
        card_number: card_number.replace(/\s/g, ''),
        card_name,
        expiry,
        cvv,
      });
      setSuccess(true);
      setTimeout(() => navigate('/my-bookings'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'การชำระเงินไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setUploading(false);
    }
  };

  if (success) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', flexDirection: 'column', gap: '1rem',
      }}>
        <div style={{ fontSize: '5rem' }}>✅</div>
        <h2>ชำระเงินสำเร็จ!</h2>
        <p style={{ color: '#a08050' }}>กำลังพาไปหน้าการจองของคุณ...</p>
      </div>
    );
  }

  return (
    <div className="container page" style={{ maxWidth: '600px' }}>
      <h1 className="page-title">ชำระเงิน</h1>
      <p className="page-subtitle">เลือกวิธีชำระเงิน</p>

      {/* ⚠️ Warning: ยังไม่เชื่อม LINE */}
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
              ยังไม่ได้เชื่อม LINE — จะ<strong>ไม่ได้รับแจ้งเตือน</strong>ก่อนถึงเวลานัด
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

      {/* สรุปการจอง */}
      {shop && slot && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>สรุปการจอง</h3>
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            {[
              ['ร้าน',     shop.name],
              ['วันที่',   slot.date],
              ['เวลา',     `${slot.start_time?.slice(0,5)} - ${slot.end_time?.slice(0,5)}`],
              ['ยอดชำระ', `฿${Number(booking?.amount || shop.price).toLocaleString()}`],
            ].map(([label, value]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#a08050' }}>{label}</span>
                <span style={{
                  color: label === 'ยอดชำระ' ? '#f5d48e' : '#f0e6cc',
                  fontWeight: label === 'ยอดชำระ' ? '600' : '400'
                }}>
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab เลือกวิธีชำระ */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
        {[
          { key: 'slip', label: '🧾 โอนเงิน + สลิป' },
          ...(CARD_ENABLED ? [{ key: 'card', label: '💳 บัตรเครดิต/เดบิต' }] : []),
        ].map(t => (
          <button key={t.key}
            onClick={() => { setPayMethod(t.key); setError(''); }}
            className={`btn ${payMethod === t.key ? 'btn-gold' : 'btn-outline'}`}
            style={{ flex: 1, padding: '0.6rem' }}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {/* ===== วิธีที่ 1: สลิป ===== */}
      {payMethod === 'slip' && (
        <>
          {/* ข้อมูลบัญชีโอน */}
          <div className="card" style={{ marginBottom: '1.5rem', borderColor: '#c9a227' }}>
            <h3 style={{ marginBottom: '0.8rem', fontSize: '1rem' }}>🏦 บัญชีสำหรับโอนเงิน</h3>
            {shop?.bank_name ? (
              <div style={{ display: 'grid', gap: '0.4rem' }}>
                {[
                  ['ธนาคาร',    shop.bank_name],
                  ['เลขบัญชี', shop.bank_account],
                  ['ชื่อบัญชี', shop.bank_account_name],
                ].map(([label, value]) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#a08050' }}>{label}</span>
                    <span style={{
                      fontWeight: label === 'เลขบัญชี' ? '600' : '400',
                      color: label === 'เลขบัญชี' ? '#f5d48e' : '#f0e6cc',
                      letterSpacing: label === 'เลขบัญชี' ? '0.1em' : '0',
                    }}>
                      {value || '-'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#e74c3c', fontSize: '0.9rem' }}>
                ⚠️ ร้านนี้ยังไม่ได้ตั้งค่าบัญชีธนาคาร กรุณาติดต่อเจ้าของร้านโดยตรง
              </p>
            )}
            <p style={{ color: '#a08050', fontSize: '0.8rem', marginTop: '0.8rem' }}>
              * กรุณาโอนเงินก่อน แล้วอัปโหลดสลิปด้านล่าง
            </p>
          </div>

          {/* อัปโหลดสลิป */}
          <div className="card">
            <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>📎 อัปโหลดสลิป</h3>
            <label style={{
              display: 'block',
              border: `2px dashed ${preview ? '#c9a227' : '#2a2a2a'}`,
              borderRadius: '8px', padding: '2rem', textAlign: 'center',
              cursor: 'pointer', marginBottom: '1rem',
              background: preview ? '#1a1000' : '#111',
            }}>
              <input type="file" accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange} style={{ display: 'none' }} />
              {preview ? (
                <img src={preview} alt="สลิป" style={{
                  maxHeight: '200px', maxWidth: '100%',
                  borderRadius: '8px', objectFit: 'contain',
                }} />
              ) : (
                <>
                  <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>📷</div>
                  <p style={{ color: '#a08050' }}>คลิกเพื่อเลือกรูปสลิป</p>
                  <p style={{ color: '#555', fontSize: '0.8rem' }}>รองรับ JPG, PNG, WEBP (สูงสุด 5MB)</p>
                </>
              )}
            </label>
            {preview && (
              <button onClick={() => { setSlip(null); setPreview(''); }}
                className="btn btn-outline"
                style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                เลือกรูปใหม่
              </button>
            )}
            <button onClick={handleSlipUpload}
              className="btn btn-gold"
              style={{ width: '100%', padding: '0.8rem', fontSize: '1rem' }}
              disabled={!slip || uploading}>
              {uploading ? 'กำลังอัปโหลด...' : '✓ ยืนยันการชำระเงิน'}
            </button>
          </div>
        </>
      )}

      {/* ===== วิธีที่ 2: บัตรเครดิต ===== */}
      {payMethod === 'card' && (
        <div className="card">
          <h3 style={{ marginBottom: '1.2rem', fontSize: '1rem' }}>💳 กรอกข้อมูลบัตร</h3>

          {/* Card Preview */}
          <div style={{
            background: 'linear-gradient(135deg, #1a1000, #2a1a00)',
            border: '1px solid #c9a227',
            borderRadius: '12px',
            padding: '1.5rem',
            marginBottom: '1.5rem',
            fontFamily: 'monospace',
          }}>
            <div style={{ color: '#f5d48e', fontSize: '1.3rem', letterSpacing: '0.2em', marginBottom: '0.8rem' }}>
              {cardForm.card_number || '•••• •••• •••• ••••'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#a08050', fontSize: '0.85rem' }}>
              <span>{cardForm.card_name || 'ชื่อบนบัตร'}</span>
              <span>{cardForm.expiry || 'MM/YY'}</span>
            </div>
          </div>

          {/* Form บัตร */}
          <div className="form-group">
            <label className="form-label">เลขบัตร 16 หลัก</label>
            <input
              type="text"
              className="form-input"
              placeholder="1234 5678 9012 3456"
              value={cardForm.card_number}
              onChange={(e) => setCardForm(p => ({ ...p, card_number: formatCardNumber(e.target.value) }))}
              maxLength={19}
              style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
            />
          </div>

          <div className="form-group">
            <label className="form-label">ชื่อบนบัตร</label>
            <input
              type="text"
              className="form-input"
              placeholder="SOMCHAI JAIDEE"
              value={cardForm.card_name}
              onChange={(e) => setCardForm(p => ({ ...p, card_name: e.target.value.toUpperCase() }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">วันหมดอายุ</label>
              <input
                type="text"
                className="form-input"
                placeholder="MM/YY"
                value={cardForm.expiry}
                onChange={(e) => setCardForm(p => ({ ...p, expiry: formatExpiry(e.target.value) }))}
                maxLength={5}
                style={{ fontFamily: 'monospace' }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">CVV</label>
              <input
                type="password"
                className="form-input"
                placeholder="•••"
                value={cardForm.cvv}
                onChange={(e) => setCardForm(p => ({ ...p, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                maxLength={4}
                style={{ fontFamily: 'monospace' }}
              />
            </div>
          </div>

          {/* หมายเหตุสำหรับทดสอบ */}
          <div style={{
            background: '#111', border: '1px solid #2a2a2a',
            borderRadius: '8px', padding: '0.8rem',
            marginBottom: '1rem', fontSize: '0.8rem', color: '#666',
          }}>
            🧪 <strong style={{ color: '#a08050' }}>โหมดทดสอบ:</strong> ใช้เลขบัตรใดก็ได้ 16 หลัก<br />
            ❌ เลขที่ขึ้นต้นด้วย <strong style={{ color: '#e74c3c' }}>0000</strong> = บัตรถูกปฏิเสธ (ทดสอบ error)
          </div>

          <button
            onClick={handleCardPayment}
            className="btn btn-gold"
            style={{ width: '100%', padding: '0.8rem', fontSize: '1rem' }}
            disabled={uploading}>
            {uploading ? '⏳ กำลังประมวลผล...' : '💳 ชำระเงินด้วยบัตร'}
          </button>
        </div>
      )}
    </div>
  );
}