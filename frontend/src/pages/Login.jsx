// ===================================================
// pages/Login.jsx  ── อัปเดต: เพิ่มปุ่ม LINE Login + ลิงก์ลืมรหัสผ่าน
// ===================================================

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import LineLoginButton from '../components/LineLoginButton';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // แสดง error จาก LINE callback (ถ้ามี)
  const lineError = searchParams.get('error');
  const lineErrorMsg =
    lineError === 'line_cancelled'
      ? 'ยกเลิกการเข้าสู่ระบบด้วย LINE'
      : lineError === 'line_failed'
      ? 'เข้าสู่ระบบด้วย LINE ไม่สำเร็จ'
      : '';

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await api.post('/api/auth/login', form);
      login(res.data.token, res.data.user);

      if (res.data.user.role === 'admin') navigate('/dashboard/admin');
      else if (res.data.user.role === 'owner') navigate('/dashboard/owner');
      else navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🔮</div>
          <h1 style={{ fontSize: '1.8rem' }}>เข้าสู่ระบบ</h1>
          <p style={{ color: '#a08050', marginTop: '0.3rem' }}>ยินดีต้อนรับกลับมา</p>
        </div>

        <div className="card">
          {/* แสดง error */}
          {(error || lineErrorMsg) && (
            <div className="alert alert-error">{error || lineErrorMsg}</div>
          )}

          {/* ปุ่ม LINE Login */}
          <LineLoginButton style={{ marginBottom: '1rem' }} />

          {/* divider */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              margin: '1rem 0',
              color: '#555',
            }}
          >
            <div style={{ flex: 1, height: 1, background: '#333' }} />
            <span style={{ fontSize: '0.85rem' }}>หรือเข้าสู่ระบบด้วยอีเมล</span>
            <div style={{ flex: 1, height: 1, background: '#333' }} />
          </div>

          {/* Form email/password */}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">อีเมล</label>
              <input
                type="email"
                name="email"
                className="form-input"
                placeholder="example@email.com"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">รหัสผ่าน</label>
              <input
                type="password"
                name="password"
                className="form-input"
                placeholder="••••••••"
                value={form.password}
                onChange={handleChange}
                required
              />
            </div>

            <div style={{ textAlign: 'right', marginBottom: '0.5rem' }}>
              <Link to="/forgot-password" style={{ color: '#a08050', fontSize: '0.85rem' }}>
                ลืมรหัสผ่าน?
              </Link>
            </div>

            <button
              type="submit"
              className="btn btn-gold"
              style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
              disabled={loading}
            >
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>

          <hr className="gold-divider" />

          <p style={{ textAlign: 'center', color: '#a08050', fontSize: '0.9rem' }}>
            ยังไม่มีบัญชี?{' '}
            <Link to="/register" style={{ color: '#c9a227' }}>
              สมัครสมาชิก
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}