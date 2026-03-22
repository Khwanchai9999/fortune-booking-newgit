// ===================================================
// pages/LineCallback.jsx  ── ไฟล์ใหม่
//
// หน้านี้รับ callback จาก backend หลัง LINE OAuth สำเร็จ
// Backend redirect มาที่ /line-callback?token=xxx&user=xxx
// หน้านี้อ่าน token + user จาก URL แล้ว login ต่อ
// ===================================================

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LineCallback() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('กำลังเข้าสู่ระบบด้วย LINE...');

  useEffect(() => {
    const token = searchParams.get('token');
    const userRaw = searchParams.get('user');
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
    // กรณีสำเร็จ: รับ token และ user จาก URL
    // ──────────────────────────────────────────────
    if (!token || !userRaw) {
      setStatus('ไม่พบข้อมูลการเข้าสู่ระบบ กรุณาลองใหม่');
      setTimeout(() => navigate('/login'), 2500);
      return;
    }

    try {
      const user = JSON.parse(decodeURIComponent(userRaw));
      const isLinked = searchParams.get('linked') === '1';

      // บันทึก token + user ลง AuthContext (และ localStorage)
      login(token, user);

      if (isLinked) {
        setStatus(`✅ เชื่อม LINE สำเร็จ! กำลังกลับสู่หน้า Dashboard...`);
      } else {
        setStatus(`ยินดีต้อนรับ ${user.name}! กำลังนำคุณไปยังหน้าหลัก...`);
      }

      // redirect ตาม role (เหมือน email login)
      setTimeout(() => {
        if (user.role === 'admin') navigate('/dashboard/admin');
        else if (user.role === 'owner') navigate('/dashboard/owner');
        else navigate('/');
      }, 1000);
    } catch (parseErr) {
      console.error('Parse user error:', parseErr);
      setStatus('เกิดข้อผิดพลาด กรุณาลองใหม่');
      setTimeout(() => navigate('/login'), 2500);
    }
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