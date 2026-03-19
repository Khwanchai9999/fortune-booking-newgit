// ===================================================
// pages/Register.jsx  ── OWASP password policy + strength meter
// ===================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import LineLoginButton from '../components/LineLoginButton';

// ─── กฎรหัสผ่าน OWASP (ต้องตรงกับ backend) ───
const RULES = [
  { id: 'length',  label: 'ความยาวอย่างน้อย 8 ตัว',              test: p => p.length >= 8 },
  { id: 'upper',   label: 'ตัวพิมพ์ใหญ่อย่างน้อย 1 ตัว (A-Z)',   test: p => /[A-Z]/.test(p) },
  { id: 'lower',   label: 'ตัวพิมพ์เล็กอย่างน้อย 1 ตัว (a-z)',   test: p => /[a-z]/.test(p) },
  { id: 'number',  label: 'ตัวเลขอย่างน้อย 1 ตัว (0-9)',          test: p => /[0-9]/.test(p) },
  { id: 'special', label: 'อักขระพิเศษอย่างน้อย 1 ตัว (!@#$%^&*)', test: p => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p) },
];

function getStrength(password) {
  const passed = RULES.filter(r => r.test(password)).length;
  if (passed <= 1) return { score: passed, label: 'อ่อนมาก', color: '#e74c3c' };
  if (passed === 2) return { score: passed, label: 'อ่อน',    color: '#e67e22' };
  if (passed === 3) return { score: passed, label: 'ปานกลาง', color: '#f1c40f' };
  if (passed === 4) return { score: passed, label: 'แข็งแกร่ง', color: '#2ecc71' };
  return { score: passed, label: 'แข็งแกร่งมาก', color: '#27ae60' };
}

export default function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '', email: '', password: '', confirmPassword: '', role: 'customer', phone: '',
  });
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwHint, setShowPwHint] = useState(false);

  const strength = getStrength(form.password);
  const allRulesPassed = RULES.every(r => r.test(form.password));

  const handleChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!allRulesPassed)
      return setError('กรุณาตั้งรหัสผ่านให้ผ่านทุกเงื่อนไข');

    if (form.password !== form.confirmPassword)
      return setError('รหัสผ่านไม่ตรงกัน');

    setLoading(true);
    try {
      await api.post('/api/auth/register', {
        name: form.name, email: form.email,
        password: form.password, role: form.role, phone: form.phone,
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
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', padding: '2rem',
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

          <LineLoginButton style={{ marginBottom: '0.5rem' }} />
          <p style={{ textAlign: 'center', color: '#666', fontSize: '0.8rem', marginBottom: '1rem' }}>
            สมัครด้วย LINE — ระบบสร้างบัญชีให้อัตโนมัติ
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.5rem 0 1.25rem', color: '#555' }}>
            <div style={{ flex: 1, height: 1, background: '#333' }} />
            <span style={{ fontSize: '0.85rem' }}>หรือสมัครด้วยอีเมล</span>
            <div style={{ flex: 1, height: 1, background: '#333' }} />
          </div>

          <form onSubmit={handleSubmit}>

            {/* Role */}
            <div className="form-group">
              <label className="form-label">สมัครในฐานะ</label>
              <div style={{ display: 'flex', gap: '1rem' }}>
                {[
                  { value: 'customer', label: '🧑 ลูกค้า' },
                  { value: 'owner',    label: '🏪 เจ้าของร้าน' },
                ].map(opt => (
                  <label key={opt.value} style={{
                    flex: 1, padding: '0.7rem',
                    border: `1px solid ${form.role === opt.value ? '#c9a227' : '#2a2a2a'}`,
                    borderRadius: '8px', cursor: 'pointer', textAlign: 'center',
                    background: form.role === opt.value ? '#1a1000' : '#1a1a1a',
                    color: form.role === opt.value ? '#c9a227' : '#a08050',
                    transition: 'all 0.2s',
                  }}>
                    <input type="radio" name="role" value={opt.value}
                      checked={form.role === opt.value} onChange={handleChange}
                      style={{ display: 'none' }} />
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

            {/* ─── รหัสผ่าน + strength meter ─── */}
            <div className="form-group">
              <label className="form-label">รหัสผ่าน</label>
              <input
                type="password" name="password" className="form-input"
                placeholder="ตั้งรหัสผ่านที่ปลอดภัย"
                value={form.password}
                onChange={handleChange}
                onFocus={() => setShowPwHint(true)}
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
              {showPwHint && form.password.length > 0 && (
                <div style={{
                  marginTop: '0.75rem', padding: '0.75rem',
                  background: '#111', borderRadius: '8px',
                  border: '1px solid #2a2a2a',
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

            <div className="form-group">
              <label className="form-label">ยืนยันรหัสผ่าน</label>
              <input type="password" name="confirmPassword" className="form-input"
                placeholder="••••••••"
                value={form.confirmPassword} onChange={handleChange} required />
              {/* เช็คว่าตรงกันไหม */}
              {form.confirmPassword.length > 0 && (
                <span style={{
                  fontSize: '0.78rem', marginTop: '4px',
                  color: form.password === form.confirmPassword ? '#27ae60' : '#e74c3c',
                }}>
                  {form.password === form.confirmPassword ? '✅ รหัสผ่านตรงกัน' : '❌ รหัสผ่านไม่ตรงกัน'}
                </span>
              )}
            </div>

            <button
              type="submit" className="btn btn-gold"
              style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', marginTop: '0.5rem' }}
              disabled={loading || !allRulesPassed || form.password !== form.confirmPassword}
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