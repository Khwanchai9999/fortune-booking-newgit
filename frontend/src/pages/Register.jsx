// ===================================================
// pages/Register.jsx
// หน้าสมัครสมาชิก — อัปเดต: เพิ่มปุ่ม LINE
// ===================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import LineLoginButton from '../components/LineLoginButton';

export default function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'customer',
    phone: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (form.password !== form.confirmPassword) {
      return setError('รหัสผ่านไม่ตรงกัน');
    }

    if (form.password.length < 8) {
      return setError('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
    }

    setLoading(true);
    try {
      await api.post('/api/auth/register', {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        phone: form.phone,
      });

      navigate('/login', { state: { message: 'สมัครสมาชิกสำเร็จ! กรุณาเข้าสู่ระบบ' } });

    } catch (err) {
      setError(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem',
      background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
    }}>
      <div style={{ width: '100%', maxWidth: '480px' }}>

        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>✨</div>
          <h1 style={{ fontSize: '1.8rem' }}>สมัครสมาชิก</h1>
          <p style={{ color: '#a08050', marginTop: '0.3rem' }}>เริ่มต้นการเดินทางของคุณ</p>
        </div>

        <div className="card">
          {error && <div className="alert alert-error">{error}</div>}

          {/* ─── ปุ่ม LINE (สมัครด้วย LINE ได้เลย ไม่ต้องกรอก form) ─── */}
          <LineLoginButton style={{ marginBottom: '0.5rem' }} />

          <p style={{ textAlign: 'center', color: '#666', fontSize: '0.8rem', marginBottom: '1rem' }}>
            สมัครด้วย LINE — ระบบสร้างบัญชีให้อัตโนมัติ
          </p>

          {/* divider */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            margin: '0.5rem 0 1.25rem', color: '#555',
          }}>
            <div style={{ flex: 1, height: 1, background: '#333' }} />
            <span style={{ fontSize: '0.85rem' }}>หรือสมัครด้วยอีเมล</span>
            <div style={{ flex: 1, height: 1, background: '#333' }} />
          </div>

          {/* ─── Form email ─── */}
          <form onSubmit={handleSubmit}>

            {/* เลือก role */}
            <div className="form-group">
              <label className="form-label">สมัครในฐานะ</label>
              <div style={{ display: 'flex', gap: '1rem' }}>
                {[
                  { value: 'customer', label: '🧑 ลูกค้า' },
                  { value: 'owner', label: '🏪 เจ้าของร้าน' },
                ].map(opt => (
                  <label key={opt.value} style={{
                    flex: 1,
                    padding: '0.7rem',
                    border: `1px solid ${form.role === opt.value ? '#c9a227' : '#2a2a2a'}`,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    textAlign: 'center',
                    background: form.role === opt.value ? '#1a1000' : '#1a1a1a',
                    color: form.role === opt.value ? '#c9a227' : '#a08050',
                    transition: 'all 0.2s',
                  }}>
                    <input
                      type="radio"
                      name="role"
                      value={opt.value}
                      checked={form.role === opt.value}
                      onChange={handleChange}
                      style={{ display: 'none' }}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">ชื่อ-นามสกุล</label>
              <input type="text" name="name" className="form-input"
                placeholder="ชื่อของคุณ" value={form.name} onChange={handleChange} required />
            </div>

            <div className="form-group">
              <label className="form-label">อีเมล</label>
              <input type="email" name="email" className="form-input"
                placeholder="example@email.com" value={form.email} onChange={handleChange} required />
            </div>

            <div className="form-group">
              <label className="form-label">เบอร์โทรศัพท์</label>
              <input type="tel" name="phone" className="form-input"
                placeholder="0812345678" value={form.phone} onChange={handleChange} />
            </div>

            <div className="form-group">
              <label className="form-label">รหัสผ่าน (อย่างน้อย 8 ตัว)</label>
              <input type="password" name="password" className="form-input"
                placeholder="••••••••" value={form.password} onChange={handleChange} required />
            </div>

            <div className="form-group">
              <label className="form-label">ยืนยันรหัสผ่าน</label>
              <input type="password" name="confirmPassword" className="form-input"
                placeholder="••••••••" value={form.confirmPassword} onChange={handleChange} required />
            </div>

            <button
              type="submit"
              className="btn btn-gold"
              style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
              disabled={loading}
            >
              {loading ? 'กำลังสมัคร...' : 'สมัครสมาชิก'}
            </button>
          </form>

          <hr className="gold-divider" />

          <p style={{ textAlign: 'center', color: '#a08050', fontSize: '0.9rem' }}>
            มีบัญชีแล้ว?{' '}
            <Link to="/login" style={{ color: '#c9a227' }}>เข้าสู่ระบบ</Link>
          </p>
        </div>
      </div>
    </div>
  );
}