// ===================================================
// pages/Checkout.jsx
// หน้าชำระเงินด้วยการอัปโหลดสลิป
// ===================================================

import { useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';

export default function Checkout() {
  const { bookingId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // รับข้อมูลจากหน้าก่อน (ShopDetail)
  const { booking, shop, slot } = location.state || {};

  const [slip, setSlip] = useState(null);
  const [preview, setPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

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

  const handleUpload = async () => {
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
      <p className="page-subtitle">อัปโหลดสลิปการโอนเงิน</p>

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

      {/* ข้อมูลบัญชีสำหรับโอน — ดึงจากข้อมูลร้านจริง */}
      <div className="card" style={{ marginBottom: '1.5rem', borderColor: '#c9a227' }}>
        <h3 style={{ marginBottom: '0.8rem', fontSize: '1rem' }}>💳 บัญชีสำหรับโอนเงิน</h3>

        {shop?.bank_name ? (
          <div style={{ display: 'grid', gap: '0.4rem' }}>
            {[
              ['ธนาคาร',   shop.bank_name],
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
          // ถ้าร้านยังไม่ได้ตั้งค่าบัญชี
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

        {error && <div className="alert alert-error">{error}</div>}

        <label style={{
          display: 'block',
          border: `2px dashed ${preview ? '#c9a227' : '#2a2a2a'}`,
          borderRadius: '8px',
          padding: '2rem',
          textAlign: 'center',
          cursor: 'pointer',
          marginBottom: '1rem',
          transition: 'border-color 0.2s',
          background: preview ? '#1a1000' : '#111',
        }}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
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
          <button
            onClick={() => { setSlip(null); setPreview(''); }}
            className="btn btn-outline"
            style={{ marginBottom: '1rem', fontSize: '0.85rem' }}
          >
            เลือกรูปใหม่
          </button>
        )}

        <button
          onClick={handleUpload}
          className="btn btn-gold"
          style={{ width: '100%', padding: '0.8rem', fontSize: '1rem' }}
          disabled={!slip || uploading}
        >
          {uploading ? 'กำลังอัปโหลด...' : '✓ ยืนยันการชำระเงิน'}
        </button>
      </div>
    </div>
  );
}