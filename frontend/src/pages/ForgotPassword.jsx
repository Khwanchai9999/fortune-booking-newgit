import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    try {
      const res = await api.post('/api/auth/forgot-password', { email });
      setStatus('success');
      setMsg(res.data.message);
    } catch (err) {
      setStatus('error');
      setMsg(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', padding: '2rem',
      background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
    }}>
      <div style={{ width: '100%', maxWidth: '420px' }}>

        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🔑</div>
          <h1 style={{ fontSize: '1.8rem' }}>ลืมรหัสผ่าน</h1>
          <p style={{ color: '#a08050', marginTop: '0.3rem' }}>
            กรอกอีเมลที่ลงทะเบียนไว้ เราจะส่งลิงก์รีเซ็ตให้
          </p>
        </div>

        <div className="card">
          {msg && (
            <div className={`alert ${status === 'success' ? 'alert-success' : 'alert-error'}`}>
              {msg}
            </div>
          )}

          {status !== 'success' && (
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">อีเมล</label>
                <input
                  type="email" className="form-input"
                  placeholder="example@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit" className="btn btn-gold"
                style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
                disabled={loading}
              >
                {loading ? 'กำลังส่ง...' : '📧 ส่งลิงก์รีเซ็ตรหัสผ่าน'}
              </button>
            </form>
          )}

          <hr className="gold-divider" />
          <p style={{ textAlign: 'center', color: '#a08050', fontSize: '0.9rem' }}>
            <Link to="/login" style={{ color: '#c9a227' }}>← กลับไปหน้าเข้าสู่ระบบ</Link>
          </p>
        </div>

      </div>
    </div>
  );
}