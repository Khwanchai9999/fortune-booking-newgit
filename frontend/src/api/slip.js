// ===================================================
// api/slip.js
// เปิดรูปสลิปในแท็บใหม่ โดยโหลดผ่าน API ที่ตรวจสิทธิ์
// รูปไม่มี URL สาธารณะ ส่งลิงก์ต่อให้คนอื่นเปิดไม่ได้
// ===================================================

import api from './axios';

export async function openSlip(paymentId) {
  const tab = window.open('', '_blank'); // เปิดก่อนรอโหลด ไม่งั้นเบราว์เซอร์มือถือจะบล็อก
  if (tab) tab.opener = null;
  try {
    const res = await api.get(`/api/payments/${paymentId}/slip`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    tab?.close();
    alert('โหลดสลิปไม่สำเร็จ กรุณาลองใหม่');
  }
}
