import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [form, setForm] = useState({ password: '', confirm: '' });
  const [status, setStatus] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) {
      setStatus('error');
      setMsg('รหัสผ่านไม่ตรงกัน');
      return;
    }
    setLoading(true);
    setMsg('');
    try {
      const res = await api.post('/api/auth/reset-password', {
        token,
        password: form.password,
      });
      setStatus('success');
      setMsg(res.data.message);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setStatus('error');
      setMsg(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
      }}>
        <div className="card" style={{ maxWidth: '400px', textAlign: 'center' }}>
          <p style={{ color: '#e74c3c' }}>❌ ลิงก์ไม่ถูกต้อง</p>
          <Link to="/forgot-password" style={{ color: '#c9a227' }}>ขอรีเซ็ตใหม่</Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', padding: '2rem',
      background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
    }}>
      <div style={{ width: '100%', maxWidth: '420px' }}>

        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🔐</div>
          <h1 style={{ fontSize: '1.8rem' }}>ตั้งรหัสผ่านใหม่</h1>
        </div>

        <div className="card">
          {msg && (
            <div className={`alert ${status === 'success' ? 'alert-success' : 'alert-error'}`}>
              {msg}
              {status === 'success' && (
                <span style={{ display: 'block', fontSize: '0.85rem', marginTop: '0.3rem' }}>
                  กำลังพาไปหน้า Login...
                </span>
              )}
            </div>
          )}

          {status !== 'success' && (
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">รหัสผ่านใหม่</label>
                <input
                  type="password" className="form-input"
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  value={form.password}
                  onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))}
                  required minLength={6}
                />
              </div>
              <div className="form-group">
                <label className="form-label">ยืนยันรหัสผ่านใหม่</label>
                <input
                  type="password" className="form-input"
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  value={form.confirm}
                  onChange={(e) => setForm(p => ({ ...p, confirm: e.target.value }))}
                  required minLength={6}
                />
              </div>
              <button
                type="submit" className="btn btn-gold"
                style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
                disabled={loading}
              >
                {loading ? 'กำลังบันทึก...' : '🔐 ตั้งรหัสผ่านใหม่'}
              </button>
            </form>
          )}
        </div>

      </div>
    </div>
  );
}