// ===================================================
// pages/dashboard/OwnerDashboard.jsx
// หน้าจัดการร้านสำหรับเจ้าของร้าน
// ===================================================

import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { SHOP_CATEGORIES } from '../../constants/shopCategories';

export default function OwnerDashboard() {
  const [shop, setShop] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [slots, setSlots] = useState([]);
  const [tab, setTab] = useState('bookings');
  const [loading, setLoading] = useState(true);

  // Form สร้างร้าน — เพิ่ม bank fields
  const [shopForm, setShopForm] = useState({
    name: '', description: '', category: '', price: '',
    bank_name: '', bank_account: '', bank_account_name: '',
    line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
    owner_reminder_minutes: 30,
  });
  const [shopImage, setShopImage] = useState(null);
  const [shopMsg, setShopMsg] = useState('');

  // Form แก้ไขร้าน
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '', description: '', category: '', price: '',
    bank_name: '', bank_account: '', bank_account_name: '',
    line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
    owner_reminder_minutes: 30,
  });
  const [editImage, setEditImage] = useState(null);
  const [editMsg, setEditMsg] = useState('');

  // Form สร้าง slot
  const [slotForm, setSlotForm] = useState({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
  const [slotMsg, setSlotMsg] = useState('');

  // Reject modal
  const [rejectModal, setRejectModal] = useState({ open: false, paymentId: null });
  const [rejectReason, setRejectReason] = useState('');

  // Reschedule modal (owner เลื่อนนัดให้ลูกค้า)
  const [rescheduleBooking, setRescheduleBooking] = useState(null);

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

  // สร้างร้านใหม่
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

  // เปิดฟอร์มแก้ไขร้าน — โหลดข้อมูลปัจจุบันมาใส่
  const handleOpenEdit = () => {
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

  // บันทึกการแก้ไขร้าน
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

  // สร้าง time slot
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

  // อนุมัติสลิป
  const handleApprovePayment = async (paymentId) => {
    try {
      await api.patch(`/api/payments/${paymentId}/approve`);
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // ปฏิเสธสลิป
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

  // เปลี่ยนสถานะการจอง
  const handleUpdateStatus = async (bookingId, status) => {
    try {
      await api.patch(`/api/bookings/${bookingId}/status`, { status });
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  if (loading) return <div className="spinner" />;

  // fields สำหรับ form สร้าง/แก้ไขร้าน (category แยกออกเป็น select ต่างหาก)
  const shopFields = [
    { name: 'name',              label: 'ชื่อร้าน',      placeholder: 'เช่น ร้านอาจารย์แมว' },
    { name: 'price',             label: 'ราคา (บาท)',     placeholder: '500', type: 'number' },
    { name: 'bank_name',         label: 'ธนาคาร',         placeholder: 'เช่น กสิกรไทย, ไทยพาณิชย์' },
    { name: 'bank_account',      label: 'เลขบัญชี',      placeholder: 'เช่น 123-4-56789-0' },
    { name: 'bank_account_name', label: 'ชื่อบัญชี',     placeholder: 'เช่น นาย สมชาย ใจดี' },
  ];

  return (
    <div className="container page">
      <h1 className="page-title">จัดการร้านดูดวง</h1>

      {/* ===== ยังไม่มีร้าน: ฟอร์มสร้างร้าน ===== */}
      {!shop ? (
        <div className="card" style={{ maxWidth: '500px' }}>
          <h2 style={{ marginBottom: '1.5rem', fontSize: '1.2rem' }}>✨ สร้างร้านของคุณ</h2>
          {shopMsg && <div className={`alert ${shopMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{shopMsg}</div>}

          <form onSubmit={handleCreateShop}>
            {shopFields.map(field => (
              <div key={field.name} className="form-group">
                <label className="form-label">{field.label}</label>
                <input
                  type={field.type || 'text'}
                  className="form-input"
                  placeholder={field.placeholder}
                  value={shopForm[field.name]}
                  onChange={(e) => setShopForm(p => ({ ...p, [field.name]: e.target.value }))}
                  required={['name', 'bank_name', 'bank_account', 'bank_account_name'].includes(field.name)}
                />
              </div>
            ))}

            {/* Category Select — ใส่หลัง name (index 0) */}
            <div className="form-group">
              <label className="form-label">ประเภทร้าน <span style={{ color: '#e74c3c' }}>*</span></label>
              <select
                className="form-input"
                value={shopForm.category}
                onChange={(e) => setShopForm(p => ({ ...p, category: e.target.value }))}
                required
              >
                <option value="">— เลือกประเภท —</option>
                {SHOP_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">คำอธิบายร้าน</label>
              <textarea className="form-input" rows="3"
                value={shopForm.description}
                onChange={(e) => setShopForm(p => ({ ...p, description: e.target.value }))} />
            </div>

            <div className="form-group">
              <label className="form-label">รูปหน้าปกร้าน</label>
              <input type="file" accept="image/*" className="form-input"
                onChange={(e) => setShopImage(e.target.files[0])} />
            </div>

            {/* ===== ช่องทางติดต่อร้าน ===== */}
            <div style={{
              borderTop: '1px solid #2a2a2a',
              marginTop: '1rem',
              paddingTop: '1rem',
            }}>
              <p style={{ color: '#c9a227', fontSize: '0.85rem', marginBottom: '1rem' }}>
                💬 ช่องทางติดต่อร้าน <span style={{ color: '#666' }}>(สำหรับแจ้งลูกค้าเมื่อถึงเวลานัด)</span>
              </p>
              {[
                { name: 'line_contact_url', label: 'ลิงก์ LINE ร้าน', placeholder: 'https://line.me/ti/p/xxx' },
                { name: 'line_id',          label: 'LINE ID ร้าน',    placeholder: '@fortuneshop' },
                { name: 'contact_phone',    label: 'เบอร์โทรร้าน',   placeholder: '08X-XXX-XXXX' },
              ].map(f => (
                <div key={f.name} className="form-group">
                  <label className="form-label">{f.label}</label>
                  <input type="text" className="form-input" placeholder={f.placeholder}
                    value={shopForm[f.name]}
                    onChange={(e) => setShopForm(p => ({ ...p, [f.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">คำแนะนำการติดต่อ</label>
                <textarea className="form-input" rows="2"
                  placeholder="เช่น ติดต่อได้ทุกวัน 9:00-21:00 น. แอดไลน์แจ้งเลขจองด้วยนะคะ"
                  value={shopForm.contact_note}
                  onChange={(e) => setShopForm(p => ({ ...p, contact_note: e.target.value }))} />
              </div>
            </div>

            <button type="submit" className="btn btn-gold" style={{ width: '100%', padding: '0.8rem' }}>
              สร้างร้าน
            </button>
          </form>
        </div>

      ) : editMode ? (
        /* ===== ฟอร์มแก้ไขร้าน ===== */
        <div className="card" style={{ maxWidth: '500px' }}>
          <h2 style={{ marginBottom: '1.5rem', fontSize: '1.2rem' }}>✏️ แก้ไขข้อมูลร้าน</h2>
          {editMsg && <div className="alert alert-error">{editMsg}</div>}

          <form onSubmit={handleUpdateShop}>
            {shopFields.map(field => (
              <div key={field.name} className="form-group">
                <label className="form-label">{field.label}</label>
                <input
                  type={field.type || 'text'}
                  className="form-input"
                  placeholder={field.placeholder}
                  value={editForm[field.name]}
                  onChange={(e) => setEditForm(p => ({ ...p, [field.name]: e.target.value }))}
                />
              </div>
            ))}

            {/* Category Select */}
            <div className="form-group">
              <label className="form-label">ประเภทร้าน <span style={{ color: '#e74c3c' }}>*</span></label>
              <select
                className="form-input"
                value={editForm.category}
                onChange={(e) => setEditForm(p => ({ ...p, category: e.target.value }))}
                required
              >
                <option value="">— เลือกประเภท —</option>
                {SHOP_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">คำอธิบายร้าน</label>
              <textarea className="form-input" rows="3"
                value={editForm.description}
                onChange={(e) => setEditForm(p => ({ ...p, description: e.target.value }))} />
            </div>

            <div className="form-group">
              <label className="form-label">รูปหน้าปกร้าน (เว้นว่างถ้าไม่เปลี่ยน)</label>
              <input type="file" accept="image/*" className="form-input"
                onChange={(e) => setEditImage(e.target.files[0])} />
            </div>

            {/* ===== ช่องทางติดต่อร้าน ===== */}
            <div style={{
              borderTop: '1px solid #2a2a2a',
              marginTop: '1rem',
              paddingTop: '1rem',
            }}>
              <p style={{ color: '#c9a227', fontSize: '0.85rem', marginBottom: '1rem' }}>
                💬 ช่องทางติดต่อร้าน <span style={{ color: '#666' }}>(สำหรับแจ้งลูกค้าเมื่อถึงเวลานัด)</span>
              </p>
              {[
                { name: 'line_contact_url', label: 'ลิงก์ LINE ร้าน', placeholder: 'https://line.me/ti/p/xxx' },
                { name: 'line_id',          label: 'LINE ID ร้าน',    placeholder: '@fortuneshop' },
                { name: 'contact_phone',    label: 'เบอร์โทรร้าน',   placeholder: '08X-XXX-XXXX' },
              ].map(f => (
                <div key={f.name} className="form-group">
                  <label className="form-label">{f.label}</label>
                  <input type="text" className="form-input" placeholder={f.placeholder}
                    value={editForm[f.name]}
                    onChange={(e) => setEditForm(p => ({ ...p, [f.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">คำแนะนำการติดต่อ</label>
                <textarea className="form-input" rows="2"
                  placeholder="เช่น ติดต่อได้ทุกวัน 9:00-21:00 น."
                  value={editForm.contact_note}
                  onChange={(e) => setEditForm(p => ({ ...p, contact_note: e.target.value }))} />
              </div>

              {/* แจ้งเตือนร้านค้าล่วงหน้า */}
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

      ) : (
        /* ===== มีร้านแล้ว: แสดงข้อมูลและ tabs ===== */
        <>
          {/* ข้อมูลร้าน */}
          <div className="card" style={{ marginBottom: '1.5rem', borderColor: '#c9a227' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.3rem' }}>{shop.name}</h2>
                <p style={{ color: '#a08050' }}>{shop.category} | ฿{Number(shop.price).toLocaleString()}</p>
                {/* แสดงข้อมูลธนาคาร */}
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

          {/* Tab Navigation */}
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
            {[
              { key: 'bookings', label: `📅 การจอง (${bookings.length})` },
              { key: 'slots',    label: `🕐 จัดการเวลา` },
            ].map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`btn ${tab === t.key ? 'btn-gold' : 'btn-outline'}`}
                style={{ padding: '0.5rem 1.2rem' }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab: รายการจอง */}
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
                          <p style={{ marginTop: '0.5rem' }}>📅 {b.date} | 🕐 {b.start_time?.slice(0,5)}</p>
                          {b.note && <p style={{ color: '#a08050', fontSize: '0.85rem', marginTop: '0.3rem' }}>📝 {b.note}</p>}
                          {/* แสดงสถานะการชำระเงิน */}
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
                          {/* ปุ่มอนุมัติ/ปฏิเสธสลิป เมื่อสถานะเป็น reviewing */}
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
                          {/* ปุ่มเลื่อนนัด — ให้ owner เลื่อนให้ลูกค้าได้ */}
                          {['pending', 'confirmed'].includes(b.status) && (
                            <button onClick={() => setRescheduleBooking(b)}
                              style={{
                                padding: '0.3rem 0.8rem', fontSize: '0.8rem',
                                background: '#1a1500', border: '1px solid #c9a227',
                                color: '#f5d48e', borderRadius: '6px', cursor: 'pointer',
                              }}>
                              📅 เลื่อนนัด
                            </button>
                          )}
                          {b.status === 'pending' && b.payment_status !== 'reviewing' && (
                            <button onClick={() => handleUpdateStatus(b.id, 'canceled')}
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

          {/* Tab: จัดการเวลา */}
          {tab === 'slots' && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '1.5rem',
            }}>

              {/* Form เพิ่มเวลา */}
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
                    <select className="form-input"
                      value={slotForm.reminder_minutes}
                      onChange={(e) => setSlotForm(p => ({ ...p, reminder_minutes: e.target.value }))}>
                      <option value="30">30 นาทีก่อน</option>
                      <option value="60">1 ชั่วโมงก่อน</option>
                      <option value="120">2 ชั่วโมงก่อน</option>
                      <option value="180">3 ชั่วโมงก่อน</option>
                      <option value="360">6 ชั่วโมงก่อน</option>
                      <option value="720">12 ชั่วโมงก่อน</option>
                      <option value="1440">1 วันก่อน</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-gold" style={{ width: '100%' }}>เพิ่ม</button>
                </form>
              </div>

              {/* รายการ slots */}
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
                          {slot.date} | {slot.start_time?.slice(0,5)}-{slot.end_time?.slice(0,5)}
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

      {/* Modal เลื่อนนัด (owner) */}
      {rescheduleBooking && (
        <OwnerRescheduleModal
          booking={rescheduleBooking}
          shopId={shop?.id}
          onClose={() => setRescheduleBooking(null)}
          onSuccess={() => { setRescheduleBooking(null); fetchBookings(); }}
        />
      )}
    </div>
  );
}
// ===================================================
// Modal เลื่อนนัด สำหรับ Owner
// ===================================================
function OwnerRescheduleModal({ booking, shopId, onClose, onSuccess }) {
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSlots = async () => {
      try {
        const res = await api.get(`/api/slots/${shopId}`);
        const free = (res.data.slots || []).filter(
          s => !s.is_booked && Number(s.id) !== Number(booking.slot_id)
        );
        setAvailableSlots(free);
      } catch {
        setError('โหลดช่วงเวลาว่างไม่สำเร็จ');
      } finally {
        setLoading(false);
      }
    };
    fetchSlots();
  }, [shopId, booking.slot_id]);

  const handleSubmit = async () => {
    if (!selectedSlotId) { setError('กรุณาเลือกช่วงเวลาใหม่'); return; }

    const slot = availableSlots.find(s => Number(s.id) === Number(selectedSlotId));
    if (!confirm(
      `ยืนยันเลื่อนนัดให้ลูกค้า?\n\n` +
      `👤 ${booking.customer_name}\n` +
      `📅 วันใหม่: ${slot?.date}\n` +
      `🕐 เวลาใหม่: ${slot?.start_time?.slice(0,5)} - ${slot?.end_time?.slice(0,5)} น.`
    )) return;

    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/api/bookings/${booking.id}/reschedule`, { new_slot_id: Number(selectedSlotId) });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'เลื่อนนัดไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSubmitting(false);
    }
  };

  const slotsByDate = availableSlots.reduce((acc, slot) => {
    if (!acc[slot.date]) acc[slot.date] = [];
    acc[slot.date].push(slot);
    return acc;
  }, {});

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: '#1a1100', border: '1px solid #c9a227', borderRadius: '12px',
        width: '100%', maxWidth: '480px', maxHeight: '80vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.2rem', borderBottom: '1px solid #2a2000' }}>
          <div>
            <h3 style={{ margin: 0, color: '#f5d48e' }}>📅 เลื่อนนัดให้ลูกค้า</h3>
            <p style={{ margin: '0.2rem 0 0', color: '#a08050', fontSize: '0.82rem' }}>
              👤 {booking.customer_name} — นัดเดิม {booking.date} เวลา {booking.start_time?.slice(0,5)} น.
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#a08050', fontSize: '1.4rem', cursor: 'pointer' }}>×</button>
        </div>

        {/* Slots */}
        <div style={{ overflowY: 'auto', padding: '1rem 1.2rem', flex: 1 }}>
          {loading && <div style={{ textAlign: 'center', color: '#a08050', padding: '2rem' }}>⏳ กำลังโหลดช่วงเวลาว่าง...</div>}

          {!loading && availableSlots.length === 0 && (
            <div style={{ textAlign: 'center', color: '#a08050', padding: '2rem' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>😔</div>
              ไม่มีช่วงเวลาว่างในขณะนี้
            </div>
          )}

          {!loading && availableSlots.length > 0 && (
            <div>
              <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '0.8rem' }}>เลือกช่วงเวลาใหม่:</p>
              {Object.entries(slotsByDate).sort(([a], [b]) => a.localeCompare(b)).map(([date, slots]) => (
                <div key={date} style={{ marginBottom: '1rem' }}>
                  <p style={{ color: '#f5d48e', fontSize: '0.82rem', fontWeight: '600', marginBottom: '0.4rem' }}>
                    📅 {new Date(date).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {slots.sort((a, b) => a.start_time.localeCompare(b.start_time)).map(slot => (
                      <button key={slot.id} onClick={() => setSelectedSlotId(slot.id)}
                        style={{
                          padding: '0.4rem 0.9rem', borderRadius: '20px', cursor: 'pointer', fontSize: '0.82rem', transition: 'all 0.15s',
                          border: `1px solid ${Number(selectedSlotId) === Number(slot.id) ? '#c9a227' : '#333'}`,
                          background: Number(selectedSlotId) === Number(slot.id) ? '#2a1f00' : '#111',
                          color: Number(selectedSlotId) === Number(slot.id) ? '#f5d48e' : '#a08050',
                        }}>
                        {slot.start_time.slice(0,5)} - {slot.end_time.slice(0,5)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div style={{ marginTop: '0.8rem', padding: '0.6rem 0.8rem', background: '#1a0000', border: '1px solid #5a1a1a', borderRadius: '6px', color: '#e74c3c', fontSize: '0.82rem' }}>
              ⚠️ {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '0.8rem 1.2rem', borderTop: '1px solid #2a2000', display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn" style={{ background: '#222', color: '#a08050', border: '1px solid #333' }} disabled={submitting}>ยกเลิก</button>
          <button onClick={handleSubmit} className="btn btn-gold" disabled={submitting || !selectedSlotId || loading}>
            {submitting ? '⏳ กำลังเลื่อนนัด...' : '✅ ยืนยันเลื่อนนัด'}
          </button>
        </div>
      </div>
    </div>
  );
}