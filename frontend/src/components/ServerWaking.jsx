// ===================================================
// components/ServerWaking.jsx
// แถบแจ้งเมื่อ server แบบฟรีเพิ่งตื่น (ครั้งแรกอาจรอประมาณ 1 นาที)
// ===================================================

import { useEffect, useState } from 'react';

export default function ServerWaking() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const onSlow = (e) => setSlow(e.detail);
    window.addEventListener('api-slow', onSlow);
    return () => window.removeEventListener('api-slow', onSlow);
  }, []);

  if (!slow) return null;
  return (
    <div role="status" style={{
      position: 'fixed', bottom: '1rem', left: '50%', transform: 'translateX(-50%)', zIndex: 2000,
      width: 'max-content', maxWidth: 'calc(100vw - 2rem)', padding: '0.7rem 1.2rem', textAlign: 'center',
      background: '#1a1a1a', border: '1px solid #c9a227', borderRadius: '8px', color: '#f5d48e', fontSize: '0.9rem',
    }}>
      ⏳ เซิร์ฟเวอร์กำลังเริ่มทำงาน ครั้งแรกอาจใช้เวลาประมาณ 1 นาที
    </div>
  );
}
