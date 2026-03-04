// ===================================================
// pages/Register.jsx
// หน้าสมัครสมาชิก
// ===================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';

export default function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'customer', // ค่าเริ่มต้นเป็นลูกค้า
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

    // ตรวจสอบ password ตรงกันไหม
    if (form.password !== form.confirmPassword) {
      return setError('รหัสผ่านไม่ตรงกัน');
    }

    // ตรวจสอบความยาว password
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

      // สมัครสำเร็จ ไปหน้า login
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
                      style={{ display: 'none' }} // ซ่อน radio button จริง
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
