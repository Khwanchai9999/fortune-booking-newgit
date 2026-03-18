// ===================================================
// components/LineLoginButton.jsx
// ===================================================

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function LineLoginButton({ style = {} }) {
  const handleLineLogin = () => {
    const url = `${API_URL}/api/auth/line/login`;

    // Android LINE in-app browser fix
    // เพิ่ม intent:// สำหรับ Android เพื่อเปิด external browser
    const ua = navigator.userAgent || '';
    const isAndroidLine = ua.includes('Android') && ua.includes('Line/');

    if (isAndroidLine) {
      // บังคับเปิด Chrome แทน LINE in-app browser
      window.location.href = `intent:${url}#Intent;scheme=https;package=com.android.chrome;end`;
    } else {
      window.location.href = url;
    }
  };

  return (
    <button
      onClick={handleLineLogin}
      style={{
        width: '100%',
        padding: '0.75rem 1rem',
        fontSize: '1rem',
        fontWeight: 600,
        color: '#ffffff',
        background: '#06C755',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.6rem',
        transition: 'background 0.2s',
        ...style,
      }}
      onMouseEnter={e => (e.currentTarget.style.background = '#05a847')}
      onMouseLeave={e => (e.currentTarget.style.background = '#06C755')}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 2C6.477 2 2 6.163 2 11.255c0 4.587 3.655 8.426 8.6 9.144.334.071.789.219.903.502.104.258.068.663.033.924l-.146.868c-.045.258-.207 1.01.886.551 1.093-.459 5.896-3.47 8.044-5.942C21.533 15.428 22 13.39 22 11.255 22 6.163 17.523 2 12 2z"/>
      </svg>
      เข้าสู่ระบบด้วย LINE
    </button>
  );
}