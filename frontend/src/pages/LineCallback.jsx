// ===================================================
// pages/LineCallback.jsx  ── ไฟล์ใหม่
//
// หน้านี้รับ callback จาก backend หลัง LINE OAuth สำเร็จ
// Backend redirect มาที่ /line-callback?code=xxx (ล็อกอิน) หรือ ?link_code=xxx (เชื่อมบัญชี)
// หน้านี้นำ code ครั้งเดียวไปแลกกับ backend — ไม่มี token อยู่ใน URL
// ===================================================

import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { getLineVerifier, clearLineVerifier } from '../api/line';

export default function LineCallback() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('กำลังเข้าสู่ระบบด้วย LINE...');

  const started = useRef(false); // code ใช้ได้ครั้งเดียว กัน StrictMode เรียกซ้ำ

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = searchParams.get('code');
    const linkCode = searchParams.get('link_code');
    const error = searchParams.get('error');

    // ──────────────────────────────────────────────
    // กรณี error: LINE login ล้มเหลว
    // ──────────────────────────────────────────────
    if (error) {
      const msg =
        error === 'line_cancelled'
          ? 'ยกเลิกการเข้าสู่ระบบด้วย LINE'
          : error === 'line_already_used'
          ? 'บัญชี LINE นี้ถูกเชื่อมกับผู้ใช้อื่นแล้ว กรุณาใช้บัญชี LINE อื่น'
          : 'เข้าสู่ระบบด้วย LINE ไม่สำเร็จ กรุณาลองใหม่';
      setStatus(msg);
      setTimeout(() => navigate('/login'), 2500);
      return;
    }

    // ──────────────────────────────────────────────
    // กรณีสำเร็จ: แลก code กับ backend
    // ──────────────────────────────────────────────
    if (!code && !linkCode) {
      setStatus('ไม่พบข้อมูลการเข้าสู่ระบบ กรุณาลองใหม่');
      setTimeout(() => navigate('/login'), 2500);
      return;
    }

    // ลบ code ออกจากประวัติเบราว์เซอร์
    window.history.replaceState(null, '', '/line-callback');

    const goHome = (role) => setTimeout(() => {
      if (role === 'admin') navigate('/dashboard/admin');
      else if (role === 'owner') navigate('/dashboard/owner');
      else navigate('/');
    }, 1000);

    const run = async () => {
      if (linkCode) {
        await api.post('/api/auth/line/link/confirm', { code: linkCode });
        const res = await api.get('/api/auth/me');
        login(localStorage.getItem('token'), res.data.user);
        setStatus(`✅ เชื่อม LINE สำเร็จ! กำลังกลับสู่หน้า Dashboard...`);
        goHome(res.data.user.role);
        return;
      }

      const res = await api.post('/api/auth/line/exchange', { code, verifier: getLineVerifier() });
      clearLineVerifier();
      login(res.data.token, res.data.user);
      setStatus(`ยินดีต้อนรับ ${res.data.user.name}! กำลังนำคุณไปยังหน้าหลัก...`);
      goHome(res.data.user.role);
    };

    run().catch((err) => {
      setStatus(err.response?.data?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
      setTimeout(() => navigate('/login'), 2500);
    });
  }, []);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(ellipse at center, #1a1000 0%, #0a0a0a 70%)',
      gap: '1.5rem',
    }}>
      {/* LINE Logo สีเขียว */}
      <div style={{
        width: 64, height: 64,
        background: '#06C755',
        borderRadius: '16px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '2rem',
      }}>
        💬
      </div>

      {/* Loading spinner */}
      <div style={{
        width: 40, height: 40,
        border: '3px solid #333',
        borderTop: '3px solid #06C755',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
      }} />

      <p style={{ color: '#a08050', fontSize: '1rem', textAlign: 'center', maxWidth: 300 }}>
        {status}
      </p>

      {/* CSS for spinner */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}