// ===================================================
// pages/Login.jsx
// หน้าเข้าสู่ระบบ
// ===================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  // State เก็บข้อมูล form
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // อัปเดตข้อมูล form เมื่อพิมพ์
  const handleChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError(''); // ล้าง error เมื่อพิมพ์ใหม่
  };

  // ส่ง form login
  const handleSubmit = async (e) => {
    e.preventDefault(); // ป้องกัน page reload

    setLoading(true);
    try {
      const res = await api.post('/api/auth/login', form);

      // บันทึก token และข้อมูล user
      login(res.data.token, res.data.user);

      // redirect ตาม role
      if (res.data.user.role === 'admin') navigate('/dashboard/admin');
      else if (res.data.user.role === 'owner') navigate('/dashboard/owner');
      else navigate('/');

    } catch (err) {
      // แสดง error message จาก server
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
      <div style={{ width: '100%', maxWidth: '420px' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🔮</div>
          <h1 style={{ fontSize: '1.8rem' }}>เข้าสู่ระบบ</h1>
          <p style={{ color: '#a08050', marginTop: '0.3rem' }}>ยินดีต้อนรับกลับมา</p>
        </div>

        {/* Form */}
        <div className="card">
          {error && <div className="alert alert-error">{error}</div>}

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
            <Link to="/register" style={{ color: '#c9a227' }}>สมัครสมาชิก</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
