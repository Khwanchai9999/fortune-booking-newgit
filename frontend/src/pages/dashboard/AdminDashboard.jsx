// ===================================================
// pages/dashboard/OwnerDashboard.jsx
// ===================================================

import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { SHOP_CATEGORIES } from '../../constants/shopCategories';
import { useAuth } from '../../context/AuthContext';

// ── helper: แปลงวันที่เป็นภาษาไทย ──
const formatDateTH = (dateVal) => {
  // รองรับทั้ง "2026-03-23" และ "2026-03-23T00:00:00.000Z"
  const str = typeof dateVal === 'string' ? dateVal : String(dateVal);
  const dateStr = str.slice(0, 10); // ตัดเอาแค่ YYYY-MM-DD
  const [y, m, d] = dateStr.split('-').map(Number);
  // ปี พ.ศ. = ค.ศ. + 543
  const thaiYear = y + 543;
  const months = ['', 'มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน',
                  'กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const days = ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
  const dayName = days[new Date(y, m - 1, d).getDay()];
  return `${dayName}ที่ ${d} ${months[m]} ${thaiYear}`;
};



export default function OwnerDashboard() {
  const { user, login } = useAuth();
  const [shop, setShop] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [slots, setSlots] = useState([]);
  const [tab, setTab] = useState('bookings');
  const [loading, setLoading] = useState(true);

  const [shopForm, setShopForm] = useState({
    name: '', description: '', category: '', price: '',
    bank_name: '', bank_account: '', bank_account_name: '',
    line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
    owner_reminder_minutes: 30,
  });
  const [shopImage, setShopImage] = useState(null);
  const [shopMsg, setShopMsg] = useState('');

  const [themeForm, setThemeForm] = useState({
    theme_primary: '#c9a227',
    theme_bg_color: '#0a0a0a',
    theme_bg_image: '',
    banner_url: '',
    welcome_text: '',
  });
  const [themeMsg, setThemeMsg] = useState('');

  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '', description: '', category: '', price: '',
    bank_name: '', bank_account: '', bank_account_name: '',
    line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
    owner_reminder_minutes: 30,
  });
  const [editImage, setEditImage] = useState(null);
  const [editMsg, setEditMsg] = useState('');

  const [slotForm, setSlotForm] = useState({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
  const [slotMsg, setSlotMsg] = useState('');

  const [rejectModal, setRejectModal] = useState({ open: false, paymentId: null });
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => { fetchMyShop(); }, []);
  useEffect(() => { if (shop) { fetchBookings(); fetchSlots(); } }, [shop]);

  const fetchMyShop = async () => {
    try {
      const res = await api.get('/api/shops/my/shop');
      if (res.data.shops.length > 0) setShop(res.data.shops[0]);
    } catch { }
    finally { setLoading(false); }
  };

  const fetchBookings = async () => {
    try {
      const res = await api.get(`/api/bookings/shop/${shop.id}`);
      setBookings(res.data.bookings);
    } catch { }
  };

  const fetchSlots = async () => {
    try {
      const res = await api.get(`/api/slots/${shop.id}`);
      setSlots(res.data.slots);
    } catch { }
  };

  const handleCreateShop = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    Object.entries(shopForm).forEach(([k, v]) => formData.append(k, v));
    if (shopImage) formData.append('image', shopImage);
    try {
      const res = await api.post('/api/shops', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShop(res.data.shop);
      setShopMsg('✅ สร้างร้านสำเร็จ!');
    } catch (err) {
      setShopMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleOpenEdit = () => {
    setThemeForm({
      theme_primary: shop.theme_primary || '#c9a227',
      theme_bg_color: shop.theme_bg_color || '#0a0a0a',
      theme_bg_image: shop.theme_bg_image || '',
      banner_url: shop.banner_url || '',
      welcome_text: shop.welcome_text || '',
    });
    setEditForm({
      name: shop.name || '',
      description: shop.description || '',
      category: shop.category || '',
      price: shop.price || '',
      bank_name: shop.bank_name || '',
      bank_account: shop.bank_account || '',
      bank_account_name: shop.bank_account_name || '',
      line_contact_url: shop.line_contact_url || '',
      line_id: shop.line_id || '',
      contact_phone: shop.contact_phone || '',
      contact_note: shop.contact_note || '',
      owner_reminder_minutes: shop.owner_reminder_minutes || 30,
    });
    setEditMode(true);
    setEditMsg('');
  };

  const handleUpdateShop = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    Object.entries(editForm).forEach(([k, v]) => formData.append(k, v));
    if (editImage) formData.append('image', editImage);
    try {
      const res = await api.put(`/api/shops/${shop.id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShop(res.data.shop);
      setEditMode(false);
      setEditMsg('');
    } catch (err) {
      setEditMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/slots', { ...slotForm, shop_id: shop.id });
      setSlotMsg('✅ เพิ่มช่วงเวลาสำเร็จ');
      setSlotForm({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
      fetchSlots();
    } catch (err) {
      setSlotMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleApprovePayment = async (paymentId) => {
    try {
      await api.patch(`/api/payments/${paymentId}/approve`);
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  const handleRejectPayment = async () => {
    try {
      await api.patch(`/api/payments/${rejectModal.paymentId}/reject`, { reason: rejectReason });
      setRejectModal({ open: false, paymentId: null });
      setRejectReason('');
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  const handleUpdateStatus = async (bookingId, status) => {
    try {
      await api.patch(`/api/bookings/${bookingId}/status`, { status });
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  const handleSaveTheme = async (e) => {
    e.preventDefault();
    setThemeMsg('');
    try {
      const fd = new FormData();
      fd.append('theme_primary',  themeForm.theme_primary);
      fd.append('theme_bg_color', themeForm.theme_bg_color);
      fd.append('welcome_text',   themeForm.welcome_text || '');
      if (themeForm._bgFile)      fd.append('theme_bg_image_file', themeForm._bgFile);
      else                        fd.append('theme_bg_image', themeForm.theme_bg_image || '');
      if (themeForm._bannerFile)  fd.append('banner_url_file', themeForm._bannerFile);
      else                        fd.append('banner_url', themeForm.banner_url || '');

      const res = await api.put(`/api/shops/${shop.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShop(res.data.shop);
      setThemeForm(p => ({ ...p, _bgFile: null, _bannerFile: null,
        theme_bg_image: res.data.shop.theme_bg_image || '',
        banner_url: res.data.shop.banner_url || '',
      }));
      setThemeMsg('✅ บันทึกธีมสำเร็จ!');
    } catch (err) {
      setThemeMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  // ── LINE Connect ──
  const handleConnectLine = () => {
    const token = localStorage.getItem('token');
    window.location.href = `https://fortune-booking-backend.onrender.com/api/auth/line/link?_token=${token}`;
  };

  const handleDisconnectLine = async () => {
    if (!confirm('ยืนยันยกเลิกการเชื่อม LINE? คุณจะไม่ได้รับแจ้งเตือนทาง LINE อีกต่อไป')) return;
    try {
      await api.put('/api/auth/line', { line_user_id: null });
      const res = await api.get('/api/auth/me');
      login(localStorage.getItem('token'), res.data.user);
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  if (loading) return <div className="spinner" />;

  const shopFields = [
    { name: 'name',              label: 'ชื่อร้าน',   placeholder: 'เช่น ร้านอาจารย์แมว' },
    { name: 'price',             label: 'ราคา (บาท)', placeholder: '500', type: 'number' },
    { name: 'bank_name',         label: 'ธนาคาร',      placeholder: 'เช่น กสิกรไทย, ไทยพาณิชย์' },
    { name: 'bank_account',      label: 'เลขบัญชี',   placeholder: 'เช่น 123-4-56789-0' },
    { name: 'bank_account_name', label: 'ชื่อบัญชี',  placeholder: 'เช่น นาย สมชาย ใจดี' },
  ];

  const centerForm = { display: 'flex', justifyContent: 'center' };
  const formCard = { maxWidth: '520px', width: '100%' };
  const req = <span style={{ color: '#e74c3c' }}>*</span>;

  return (
    <div className="container page">

      <h1 className="page-title" style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        จัดการร้านดูดวง
      </h1>

      {/* ── LINE Connect Banner ── */}
      {user && !user.line_user_id && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.8rem',
          background: '#0d1a00', border: '1px solid #06C755',
          borderRadius: '8px', padding: '0.8rem 1rem', marginBottom: '1.5rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '1.2rem' }}>💬</span>
            <span style={{ color: '#f5d48e', fontSize: '0.9rem' }}>
              เชื่อม LINE เพื่อรับแจ้งเตือนเมื่อมี<strong>การจองใหม่</strong>และ<strong>สลิปรออนุมัติ</strong>
            </span>
          </div>
          <button
            onClick={handleConnectLine}
            style={{
              padding: '0.4rem 1.1rem', fontSize: '0.85rem', fontWeight: '600',
              background: '#06C755', color: '#fff', border: 'none',
              borderRadius: '6px', cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            💬 เชื่อม LINE
          </button>
        </div>
      )}
      {user && user.line_user_id && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.8rem',
          background: '#001a00', border: '1px solid #27ae60',
          borderRadius: '8px', padding: '0.7rem 1rem', marginBottom: '1.5rem',
        }}>
          <span style={{ color: '#2ecc71', fontSize: '0.88rem' }}>
            ✅ เชื่อมต่อ LINE แล้ว — คุณจะได้รับแจ้งเตือนทาง LINE เมื่อมีการจองและสลิป
          </span>
          <button
            onClick={handleDisconnectLine}
            style={{
              padding: '0.3rem 0.8rem', fontSize: '0.8rem',
              background: 'none', color: '#e74c3c',
              border: '1px solid #e74c3c', borderRadius: '6px', cursor: 'pointer',
            }}>
            ยกเลิกการเชื่อม
          </button>
        </div>
      )}

      {/* ===== ยังไม่มีร้าน: ฟอร์มสร้างร้าน ===== */}
      {!shop ? (
        <div style={centerForm}>
          <div className="card" style={formCard}>
            <h2 style={{ marginBottom: '0.5rem', fontSize: '1.2rem' }}>✨ สร้างร้านของคุณ</h2>
            <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>
              {req} หมายถึงจำเป็นต้องกรอก
            </p>
            {shopMsg && <div className={`alert ${shopMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{shopMsg}</div>}

            <form onSubmit={handleCreateShop}>
              {shopFields.map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label} {req}</label>
                  <input
                    type={field.type || 'text'}
                    className="form-input"
                    placeholder={field.placeholder}
                    value={shopForm[field.name]}
                    onChange={(e) => setShopForm(p => ({ ...p, [field.name]: e.target.value }))}
                    required
                  />
                </div>
              ))}

              <div className="form-group">
                <label className="form-label">ประเภทร้าน {req}</label>
                <select className="form-input"
                  value={shopForm.category}
                  onChange={(e) => setShopForm(p => ({ ...p, category: e.target.value }))}
                  required>
                  <option value="">— เลือกประเภท —</option>
                  {SHOP_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">คำอธิบายร้าน {req}</label>
                <textarea className="form-input" rows="3"
                  placeholder="อธิบายบริการของร้านคุณ"
                  value={shopForm.description}
                  onChange={(e) => setShopForm(p => ({ ...p, description: e.target.value }))}
                  required />
              </div>

              <div className="form-group">
                <label className="form-label">รูปหน้าปกร้าน {req}</label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setShopImage(e.target.files[0])}
                  required />
              </div>

              <div style={{ borderTop: '1px solid #2a2a2a', marginTop: '1rem', paddingTop: '1rem' }}>
                <p style={{ color: '#c9a227', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  💬 ช่องทางติดต่อร้าน {req}
                  <span style={{ color: '#666' }}> (ใช้ส่งให้ลูกค้าตอนถึงคิว — กรอกให้ครบทุกช่อง)</span>
                </p>
                {[
                  { name: 'line_contact_url', label: 'ลิงก์ LINE ร้าน', placeholder: 'https://line.me/ti/p/xxx' },
                  { name: 'line_id',          label: 'LINE ID ร้าน',    placeholder: '@fortuneshop' },
                  { name: 'contact_phone',    label: 'เบอร์โทรร้าน',   placeholder: '08X-XXX-XXXX' },
                ].map(f => (
                  <div key={f.name} className="form-group">
                    <label className="form-label">{f.label} {req}</label>
                    <input type="text" className="form-input" placeholder={f.placeholder}
                      value={shopForm[f.name]}
                      onChange={(e) => setShopForm(p => ({ ...p, [f.name]: e.target.value }))}
                      required />
                  </div>
                ))}
                <div className="form-group">
                  <label className="form-label">คำแนะนำการติดต่อ {req}</label>
                  <textarea className="form-input" rows="2"
                    placeholder="เช่น ติดต่อได้ทุกวัน 9:00-21:00 น. แอดไลน์แจ้งเลขจองด้วยนะคะ"
                    value={shopForm.contact_note}
                    onChange={(e) => setShopForm(p => ({ ...p, contact_note: e.target.value }))}
                    required />
                </div>
              </div>

              <button type="submit" className="btn btn-gold" style={{ width: '100%', padding: '0.8rem' }}>
                สร้างร้าน
              </button>
            </form>
          </div>
        </div>

      ) : editMode ? (
        /* ===== ฟอร์มแก้ไขร้าน ===== */
        <div style={centerForm}>
          <div className="card" style={formCard}>
            <h2 style={{ marginBottom: '0.5rem', fontSize: '1.2rem' }}>✏️ แก้ไขข้อมูลร้าน</h2>
            <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>
              {req} หมายถึงจำเป็นต้องกรอก
            </p>
            {editMsg && <div className="alert alert-error">{editMsg}</div>}

            <form onSubmit={handleUpdateShop}>
              {shopFields.map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label} {req}</label>
                  <input
                    type={field.type || 'text'}
                    className="form-input"
                    placeholder={field.placeholder}
                    value={editForm[field.name]}
                    onChange={(e) => setEditForm(p => ({ ...p, [field.name]: e.target.value }))}
                    required
                  />
                </div>
              ))}

              <div className="form-group">
                <label className="form-label">ประเภทร้าน {req}</label>
                <select className="form-input"
                  value={editForm.category}
                  onChange={(e) => setEditForm(p => ({ ...p, category: e.target.value }))}
                  required>
                  <option value="">— เลือกประเภท —</option>
                  {SHOP_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">คำอธิบายร้าน {req}</label>
                <textarea className="form-input" rows="3"
                  placeholder="อธิบายบริการของร้านคุณ"
                  value={editForm.description}
                  onChange={(e) => setEditForm(p => ({ ...p, description: e.target.value }))}
                  required />
              </div>

              <div className="form-group">
                <label className="form-label">รูปหน้าปกร้าน
                  <span style={{ color: '#666', fontWeight: 400, fontSize: '0.8rem', marginLeft: '0.4rem' }}>
                    (เว้นว่างถ้าไม่เปลี่ยน)
                  </span>
                </label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setEditImage(e.target.files[0])} />
              </div>

              <div style={{ borderTop: '1px solid #2a2a2a', marginTop: '1rem', paddingTop: '1rem' }}>
                <p style={{ color: '#c9a227', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  💬 ช่องทางติดต่อร้าน {req}
                  <span style={{ color: '#666' }}> (ใช้ส่งให้ลูกค้าตอนถึงคิว — กรอกให้ครบทุกช่อง)</span>
                </p>
                {[
                  { name: 'line_contact_url', label: 'ลิงก์ LINE ร้าน', placeholder: 'https://line.me/ti/p/xxx' },
                  { name: 'line_id',          label: 'LINE ID ร้าน',    placeholder: '@fortuneshop' },
                  { name: 'contact_phone',    label: 'เบอร์โทรร้าน',   placeholder: '08X-XXX-XXXX' },
                ].map(f => (
                  <div key={f.name} className="form-group">
                    <label className="form-label">{f.label} {req}</label>
                    <input type="text" className="form-input" placeholder={f.placeholder}
                      value={editForm[f.name]}
                      onChange={(e) => setEditForm(p => ({ ...p, [f.name]: e.target.value }))}
                      required />
                  </div>
                ))}
                <div className="form-group">
                  <label className="form-label">คำแนะนำการติดต่อ {req}</label>
                  <textarea className="form-input" rows="2"
                    placeholder="เช่น ติดต่อได้ทุกวัน 9:00-21:00 น."
                    value={editForm.contact_note}
                    onChange={(e) => setEditForm(p => ({ ...p, contact_note: e.target.value }))}
                    required />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    🔔 แจ้งเตือนร้านล่วงหน้า
                    <span style={{ color: '#666', fontWeight: 400, fontSize: '0.8rem', marginLeft: '0.4rem' }}>
                      (ระบบจะเตือนคุณก่อนถึงคิวลูกค้า)
                    </span>
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                    {[10, 15, 30, 60].map(m => (
                      <button key={m} type="button"
                        onClick={() => setEditForm(p => ({ ...p, owner_reminder_minutes: m }))}
                        className="btn"
                        style={{
                          padding: '0.3rem 0.7rem', fontSize: '0.8rem',
                          background: editForm.owner_reminder_minutes === m ? '#c9a227' : '#1a1a1a',
                          color: editForm.owner_reminder_minutes === m ? '#000' : '#f0e6cc',
                          border: `1px solid ${editForm.owner_reminder_minutes === m ? '#c9a227' : '#2a2a2a'}`,
                        }}>
                        {m} นาที
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input type="number" className="form-input" min="1" max="1440"
                      value={editForm.owner_reminder_minutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value);
                        if (!isNaN(v) && v >= 1) setEditForm(p => ({ ...p, owner_reminder_minutes: v }));
                      }}
                      style={{ maxWidth: '90px' }} />
                    <span style={{ color: '#a08050', fontSize: '0.85rem' }}>นาทีก่อนถึงคิว</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.8rem' }}>
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>
                  💾 บันทึก
                </button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setEditMode(false)}>
                  ยกเลิก
                </button>
              </div>
            </form>
          </div>
        </div>

      ) : (
        /* ===== มีร้านแล้ว: แสดงข้อมูลและ tabs ===== */
        <>
          <div className="card" style={{ marginBottom: '1.5rem', borderColor: '#c9a227' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.3rem' }}>{shop.name}</h2>
                <p style={{ color: '#a08050' }}>{shop.category} | ฿{Number(shop.price).toLocaleString()}</p>
                {shop.bank_name && (
                  <p style={{ color: '#a08050', fontSize: '0.85rem', marginTop: '0.4rem' }}>
                    🏦 {shop.bank_name} | {shop.bank_account} | {shop.bank_account_name}
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <span className={`badge ${shop.is_active ? 'badge-confirmed' : 'badge-canceled'}`}>
                  {shop.is_active ? 'เปิดอยู่' : 'ปิดอยู่'}
                </span>
                <button className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.85rem' }}
                  onClick={handleOpenEdit}>
                  ✏️ แก้ไขร้าน
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {[
              { key: 'bookings', label: `📅 การจอง (${bookings.length})` },
              { key: 'slots',    label: `🕐 จัดการเวลา` },
              { key: 'theme',    label: `🎨 ตกแต่งร้าน` },
            ].map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`btn ${tab === t.key ? 'btn-gold' : 'btn-outline'}`}
                style={{ padding: '0.5rem 1.2rem' }}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'bookings' && (
            <div>
              {bookings.length === 0 ? (
                <p style={{ color: '#a08050', textAlign: 'center', padding: '2rem' }}>ยังไม่มีการจอง</p>
              ) : (
                <div style={{ display: 'grid', gap: '1rem' }}>
                  {bookings.map(b => (
                    <div key={b.id} className="card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                        <div>
                          <p style={{ fontWeight: '600' }}>👤 {b.customer_name}</p>
                          <p style={{ color: '#a08050', fontSize: '0.85rem' }}>{b.customer_phone}</p>
                          <p style={{ marginTop: '0.5rem' }}>📅 {formatDateTH(b.date)} | 🕐 {b.start_time?.slice(0,5)} น.</p>
                          {b.note && <p style={{ color: '#a08050', fontSize: '0.85rem', marginTop: '0.3rem' }}>📝 {b.note}</p>}
                          <p style={{ fontSize: '0.82rem', marginTop: '0.3rem', color: b.payment_status === 'reviewing' ? '#f39c12' : b.payment_status === 'paid' ? '#27ae60' : '#a08050' }}>
                            💳 {b.payment_status === 'reviewing' ? '⏳ รออนุมัติสลิป' : b.payment_status === 'paid' ? '✅ ชำระแล้ว' : b.payment_status === 'pending' ? 'ยังไม่ชำระ' : b.payment_status}
                          </p>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          <span className={`badge badge-${b.status}`}>{b.status}</span>
                          {b.slip_url && (
                            <a href={b.slip_url} target="_blank"
                              className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                              🖼 ดูสลิป
                            </a>
                          )}
                          {b.payment_status === 'reviewing' && (
                            <>
                              <button onClick={() => handleApprovePayment(b.payment_id)}
                                className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                                ✅ อนุมัติสลิป
                              </button>
                              <button onClick={() => setRejectModal({ open: true, paymentId: b.payment_id })}
                                className="btn btn-danger" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                                ❌ ปฏิเสธ
                              </button>
                            </>
                          )}
                          {b.status === 'confirmed' && (
                            <button onClick={() => handleUpdateStatus(b.id, 'completed')}
                              className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                              เสร็จสิ้น
                            </button>
                          )}
                          {['pending', 'confirmed'].includes(b.status) && b.payment_status !== 'reviewing' && (
                            <button onClick={() => {
                              if (confirm(`ยืนยันยกเลิกการจองของ "${b.customer_name}"?\nวันที่ ${b.date?.slice(0,10)} เวลา ${b.start_time?.slice(0,5)} น.`)) {
                                handleUpdateStatus(b.id, 'canceled');
                              }
                            }}
                              className="btn btn-danger" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                              ยกเลิก
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'theme' && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ maxWidth: '520px', width: '100%' }}>
              <div className="card">
                <h3 style={{ marginBottom: '0.3rem', fontSize: '1rem' }}>🎨 ตกแต่งหน้าร้าน</h3>
                <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>
                  ปรับแต่งสีและรูปแบบหน้าร้านของคุณ
                </p>
                {themeMsg && <div className={`alert ${themeMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{themeMsg}</div>}
                <form onSubmit={handleSaveTheme}>

                  <div className="form-group">
                    <label className="form-label">🎨 สีหลักของร้าน</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input type="color" value={themeForm.theme_primary}
                        onChange={(e) => setThemeForm(p => ({ ...p, theme_primary: e.target.value }))}
                        style={{ width: '48px', height: '40px', padding: '2px', borderRadius: '6px', border: '1px solid #2a2a2a', background: '#1a1a1a', cursor: 'pointer' }} />
                      <input type="text" className="form-input" value={themeForm.theme_primary}
                        onChange={(e) => setThemeForm(p => ({ ...p, theme_primary: e.target.value }))}
                        placeholder="#c9a227" style={{ maxWidth: '120px' }} />
                      <span style={{ color: '#a08050', fontSize: '0.82rem' }}>ใช้กับปุ่ม, เส้นขอบ, ไฮไลต์</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                      {['#c9a227','#e74c3c','#9b59b6','#3498db','#27ae60','#e67e22','#1abc9c','#e91e63'].map(c => (
                        <button key={c} type="button"
                          onClick={() => setThemeForm(p => ({ ...p, theme_primary: c }))}
                          style={{ width: '28px', height: '28px', borderRadius: '50%', background: c, border: themeForm.theme_primary === c ? '3px solid #fff' : '2px solid transparent', cursor: 'pointer' }} />
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">🌑 สีพื้นหลังร้าน</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input type="color" value={themeForm.theme_bg_color}
                        onChange={(e) => setThemeForm(p => ({ ...p, theme_bg_color: e.target.value }))}
                        style={{ width: '48px', height: '40px', padding: '2px', borderRadius: '6px', border: '1px solid #2a2a2a', background: '#1a1a1a', cursor: 'pointer' }} />
                      <input type="text" className="form-input" value={themeForm.theme_bg_color}
                        onChange={(e) => setThemeForm(p => ({ ...p, theme_bg_color: e.target.value }))}
                        placeholder="#0a0a0a" style={{ maxWidth: '120px' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                      {['#0a0a0a','#0a0a1a','#0a1a0a','#1a0a0a','#0d1b2a','#1a0a2a','#1a1a00','#0a1a1a'].map(c => (
                        <button key={c} type="button"
                          onClick={() => setThemeForm(p => ({ ...p, theme_bg_color: c }))}
                          style={{ width: '28px', height: '28px', borderRadius: '50%', background: c, border: themeForm.theme_bg_color === c ? '3px solid #fff' : '2px solid #555', cursor: 'pointer' }} />
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">🖼 รูปพื้นหลังร้าน <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                    <input type="file" accept="image/*" className="form-input"
                      onChange={(e) => setThemeForm(p => ({ ...p, _bgFile: e.target.files[0] }))} />
                    {themeForm.theme_bg_image && !themeForm._bgFile && (
                      <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <img src={themeForm.theme_bg_image} alt="bg preview" style={{ width: '60px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                        <span style={{ color: '#a08050', fontSize: '0.78rem' }}>รูปปัจจุบัน</span>
                        <button type="button" onClick={() => setThemeForm(p => ({ ...p, theme_bg_image: '', _bgFile: null }))}
                          style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '0.8rem' }}>✕ ลบ</button>
                      </div>
                    )}
                    <span style={{ color: '#a08050', fontSize: '0.78rem' }}>ถ้าไม่อัพโหลดจะใช้สีพื้นหลังแทน</span>
                  </div>

                  <div className="form-group">
                    <label className="form-label">🏷 รูป Banner <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                    <input type="file" accept="image/*" className="form-input"
                      onChange={(e) => setThemeForm(p => ({ ...p, _bannerFile: e.target.files[0] }))} />
                    {themeForm.banner_url && !themeForm._bannerFile && (
                      <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <img src={themeForm.banner_url} alt="banner preview" style={{ width: '80px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                        <span style={{ color: '#a08050', fontSize: '0.78rem' }}>Banner ปัจจุบัน</span>
                        <button type="button" onClick={() => setThemeForm(p => ({ ...p, banner_url: '', _bannerFile: null }))}
                          style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '0.8rem' }}>✕ ลบ</button>
                      </div>
                    )}
                    <span style={{ color: '#a08050', fontSize: '0.78rem' }}>แสดงเป็น Banner แถบด้านบนหน้าร้าน</span>
                  </div>

                  <div className="form-group">
                    <label className="form-label">💬 ข้อความต้อนรับ <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                    <textarea className="form-input" rows="2"
                      placeholder="เช่น ✨ ยินดีต้อนรับสู่ร้านดูดวง กรุณาเลือกวันเวลาที่ต้องการ"
                      value={themeForm.welcome_text}
                      onChange={(e) => setThemeForm(p => ({ ...p, welcome_text: e.target.value }))} />
                  </div>

                  <div style={{
                    background: themeForm.theme_bg_color,
                    backgroundImage: themeForm.theme_bg_image ? `url(${themeForm.theme_bg_image})` : undefined,
                    backgroundSize: 'cover', backgroundPosition: 'center',
                    border: `2px solid ${themeForm.theme_primary}`,
                    borderRadius: '8px', padding: '1rem', marginBottom: '1rem',
                  }}>
                    <p style={{ color: themeForm.theme_primary, fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '0.4rem' }}>
                      ตัวอย่างธีม
                    </p>
                    {themeForm.welcome_text && (
                      <p style={{ color: '#f0e6cc', fontSize: '0.82rem', marginBottom: '0.5rem' }}>{themeForm.welcome_text}</p>
                    )}
                    <button type="button" style={{
                      background: themeForm.theme_primary, color: '#000',
                      border: 'none', borderRadius: '6px', padding: '0.4rem 1rem',
                      fontWeight: '600', cursor: 'default', fontSize: '0.85rem',
                    }}>
                      🔮 จองเลย
                    </button>
                  </div>

                  <button type="submit" className="btn btn-gold" style={{ width: '100%', padding: '0.8rem' }}>
                    💾 บันทึกธีม
                  </button>
                </form>
              </div>
            </div>
            </div>
          )}

          {tab === 'slots' && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '1.5rem',
            }}>
              <div className="card">
                <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>➕ เพิ่มช่วงเวลา</h3>
                {slotMsg && <div className={`alert ${slotMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{slotMsg}</div>}
                <form onSubmit={handleCreateSlot}>
                  <div className="form-group">
                    <label className="form-label">วันที่</label>
                    <input type="date" className="form-input"
                      min={new Date().toISOString().split('T')[0]}
                      value={slotForm.date}
                      onChange={(e) => setSlotForm(p => ({ ...p, date: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">เวลาเริ่ม</label>
                    <input type="time" className="form-input"
                      value={slotForm.start_time}
                      onChange={(e) => setSlotForm(p => ({ ...p, start_time: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">เวลาสิ้นสุด</label>
                    <input type="time" className="form-input"
                      value={slotForm.end_time}
                      onChange={(e) => setSlotForm(p => ({ ...p, end_time: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">⏰ แจ้งเตือนล่วงหน้า</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      {[10, 30, 60, 120, 360, 1440].map(m => (
                        <button key={m} type="button"
                          onClick={() => setSlotForm(p => ({ ...p, reminder_minutes: String(m) }))}
                          className="btn"
                          style={{
                            padding: '0.3rem 0.6rem', fontSize: '0.8rem',
                            background: slotForm.reminder_minutes === String(m) ? '#c9a227' : '#1a1a1a',
                            color: slotForm.reminder_minutes === String(m) ? '#000' : '#f0e6cc',
                            border: `1px solid ${slotForm.reminder_minutes === String(m) ? '#c9a227' : '#2a2a2a'}`,
                          }}>
                          {m < 60 ? `${m} นาที` : m < 1440 ? `${m/60} ชม.` : '1 วัน'}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <input type="number" className="form-input" min="1" max="1440"
                        value={slotForm.reminder_minutes}
                        onChange={(e) => {
                          const v = parseInt(e.target.value);
                          if (!isNaN(v) && v >= 1) setSlotForm(p => ({ ...p, reminder_minutes: String(v) }));
                        }}
                        style={{ maxWidth: '90px' }} />
                      <span style={{ color: '#a08050', fontSize: '0.85rem' }}>นาทีก่อนถึงเวลา</span>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-gold" style={{ width: '100%' }}>เพิ่ม</button>
                </form>
              </div>

              <div className="card">
                <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>🕐 ช่วงเวลาที่เปิดอยู่</h3>
                {slots.length === 0 ? (
                  <p style={{ color: '#a08050', fontSize: '0.9rem' }}>ยังไม่มีช่วงเวลา</p>
                ) : (
                  <div style={{ display: 'grid', gap: '0.5rem', maxHeight: '400px', overflowY: 'auto' }}>
                    {slots.map(slot => (
                      <div key={slot.id} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '0.5rem 0.8rem', background: '#111', borderRadius: '6px',
                      }}>
                        <span style={{ fontSize: '0.9rem' }}>
                          {formatDateTH(slot.date)} | {slot.start_time?.slice(0,5)}-{slot.end_time?.slice(0,5)} น.
                        </span>
                        <button
                          onClick={async () => { await api.delete(`/api/slots/${slot.id}`); fetchSlots(); }}
                          style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '1rem' }}>
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal ปฏิเสธสลิป */}
      {rejectModal.open && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card" style={{ width: '100%', maxWidth: '400px' }}>
            <h3 style={{ marginBottom: '1rem' }}>❌ ปฏิเสธสลิป</h3>
            <div className="form-group">
              <label className="form-label">เหตุผล (ไม่บังคับ)</label>
              <input type="text" className="form-input"
                placeholder="เช่น สลิปไม่ชัดเจน, ยอดเงินไม่ถูกต้อง"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '0.8rem' }}>
              <button onClick={handleRejectPayment} className="btn btn-danger" style={{ flex: 1 }}>
                ยืนยันปฏิเสธ
              </button>
              <button onClick={() => { setRejectModal({ open: false, paymentId: null }); setRejectReason(''); }}
                className="btn btn-outline" style={{ flex: 1 }}>
                ยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}