// ===================================================
// pages/ResetPassword.jsx  ── OWASP password policy + strength meter
// ===================================================

import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

// ─── กฎรหัสผ่าน OWASP (ต้องตรงกับ backend) ───
const RULES = [
  { id: 'length',  label: 'ความยาวอย่างน้อย 8 ตัว',               test: p => p.length >= 8 },
  { id: 'upper',   label: 'ตัวพิมพ์ใหญ่อย่างน้อย 1 ตัว (A-Z)',    test: p => /[A-Z]/.test(p) },
  { id: 'lower',   label: 'ตัวพิมพ์เล็กอย่างน้อย 1 ตัว (a-z)',    test: p => /[a-z]/.test(p) },
  { id: 'number',  label: 'ตัวเลขอย่างน้อย 1 ตัว (0-9)',           test: p => /[0-9]/.test(p) },
  { id: 'special', label: 'อักขระพิเศษอย่างน้อย 1 ตัว (!@#$%^&*)', test: p => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p) },
];

function getStrength(password) {
  const passed = RULES.filter(r => r.test(password)).length;
  if (passed <= 1) return { score: passed, label: 'อ่อนมาก',      color: '#e74c3c' };
  if (passed === 2) return { score: passed, label: 'อ่อน',         color: '#e67e22' };
  if (passed === 3) return { score: passed, label: 'ปานกลาง',      color: '#f1c40f' };
  if (passed === 4) return { score: passed, label: 'แข็งแกร่ง',    color: '#2ecc71' };
  return              { score: passed, label: 'แข็งแกร่งมาก', color: '#27ae60' };
}

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate       = useNavigate();
  const token          = searchParams.get('token');

  const [form, setForm]       = useState({ password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [success, setSuccess] = useState(false);

  const strength     = getStrength(form.password);
  const allRulesPassed = RULES.every(r => r.test(form.password));

  // ถ้าไม่มี token ใน URL
  if (!token) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: '2rem',
        background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
      }}>
        <div className="card" style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>❌</div>
          <h2>ลิงก์ไม่ถูกต้อง</h2>
          <p style={{ color: '#a08050', margin: '1rem 0' }}>
            ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว
          </p>
          <Link to="/forgot-password" className="btn btn-gold"
            style={{ display: 'block', padding: '0.7rem' }}>
            ขอลิงก์ใหม่
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!allRulesPassed)
      return setError('กรุณาตั้งรหัสผ่านให้ผ่านทุกเงื่อนไข');

    if (form.password !== form.confirm)
      return setError('รหัสผ่านไม่ตรงกัน');

    setLoading(true);
    try {
      await api.post('/api/auth/reset-password', { token, password: form.password });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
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
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🔐</div>
          <h1 style={{ fontSize: '1.8rem' }}>ตั้งรหัสผ่านใหม่</h1>
          <p style={{ color: '#a08050', marginTop: '0.3rem' }}>กรอกรหัสผ่านใหม่ที่ปลอดภัย</p>
        </div>

        <div className="card">
          {success ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>✅</div>
              <h3 style={{ color: '#27ae60', marginBottom: '0.5rem' }}>รีเซ็ตสำเร็จ!</h3>
              <p style={{ color: '#a08050', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                กำลังพาไปหน้าเข้าสู่ระบบ...
              </p>
              <Link to="/login" className="btn btn-gold" style={{ display: 'block', padding: '0.7rem' }}>
                เข้าสู่ระบบเลย
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {error && <div className="alert alert-error">{error}</div>}

              {/* ─── รหัสผ่านใหม่ + strength meter ─── */}
              <div className="form-group">
                <label className="form-label">รหัสผ่านใหม่</label>
                <input
                  type="password" className="form-input"
                  placeholder="ตั้งรหัสผ่านที่ปลอดภัย"
                  value={form.password}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  required
                />

                {/* Strength bar */}
                {form.password.length > 0 && (
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '4px' }}>
                      {[1,2,3,4,5].map(i => (
                        <div key={i} style={{
                          flex: 1, height: '4px', borderRadius: '2px',
                          background: i <= strength.score ? strength.color : '#2a2a2a',
                          transition: 'background 0.3s',
                        }} />
                      ))}
                    </div>
                    <span style={{ fontSize: '0.78rem', color: strength.color, fontWeight: '600' }}>
                      {strength.label}
                    </span>
                  </div>
                )}

                {/* Checklist */}
                {form.password.length > 0 && (
                  <div style={{
                    marginTop: '0.75rem', padding: '0.75rem',
                    background: '#111', borderRadius: '8px', border: '1px solid #2a2a2a',
                  }}>
                    {RULES.map(rule => {
                      const passed = rule.test(form.password);
                      return (
                        <div key={rule.id} style={{
                          display: 'flex', alignItems: 'center', gap: '0.4rem',
                          fontSize: '0.8rem', marginBottom: '0.3rem',
                          color: passed ? '#27ae60' : '#a08050',
                        }}>
                          <span>{passed ? '✅' : '○'}</span>
                          <span style={{ textDecoration: passed ? 'line-through' : 'none' }}>
                            {rule.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ยืนยันรหัสผ่าน */}
              <div className="form-group">
                <label className="form-label">ยืนยันรหัสผ่านใหม่</label>
                <input
                  type="password" className="form-input"
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  value={form.confirm}
                  onChange={e => setForm(p => ({ ...p, confirm: e.target.value }))}
                  required
                />
                {form.confirm.length > 0 && (
                  <span style={{
                    fontSize: '0.78rem', marginTop: '4px',
                    color: form.password === form.confirm ? '#27ae60' : '#e74c3c',
                  }}>
                    {form.password === form.confirm ? '✅ รหัสผ่านตรงกัน' : '❌ รหัสผ่านไม่ตรงกัน'}
                  </span>
                )}
              </div>

              <button
                type="submit" className="btn btn-gold"
                style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
                disabled={loading || !allRulesPassed || form.password !== form.confirm}
              >
                {loading ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}