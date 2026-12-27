// ===================================================
// pages/dashboard/AdminDashboard.jsx
// หน้า Dashboard สำหรับ Admin — จัดการทุกร้านได้ครบ
// ✅ เพิ่ม: ดูการจองทุกร้าน, อนุมัติ/ปฏิเสธสลิป, เลื่อนนัด
// ===================================================

import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { openSlip } from '../../api/slip';
import SlotFromDate from '../../components/SlotFromDate';
import { SHOP_CATEGORIES } from '../../constants/shopCategories';
import { useAuth } from '../../context/AuthContext';
import { startLineLink } from '../../api/line';
import { todayBangkok, TIME_ZONE } from '../../utils/date';

export default function AdminDashboard() {
  const { user, login } = useAuth();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [shops, setShops] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [tab, setTab] = useState('stats');
  const [loading, setLoading] = useState(true);

  // state แก้ไขร้าน
  const [editShop, setEditShop] = useState(null);
  const [editShopForm, setEditShopForm] = useState({});
  const [editShopImage, setEditShopImage] = useState(null);
  const [shopMsg, setShopMsg] = useState('');

  // state สร้างร้านใหม่
  const [createShopOpen, setCreateShopOpen] = useState(false);
  const [createShopForm, setCreateShopForm] = useState({
    name: '', description: '', category: '', price: '',
    bank_name: '', bank_account: '', bank_account_name: '',
    line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
    owner_reminder_minutes: '30',
  });
  const [createShopImage, setCreateShopImage] = useState(null);
  const [createShopMsg, setCreateShopMsg] = useState('');

  // state ตกแต่งธีมร้าน (admin)
  const [themeShop, setThemeShop] = useState(null);
  const [themeForm, setThemeForm] = useState({});
  const [themeMsg, setThemeMsg] = useState('');

  // state แก้ไขผู้ใช้
  const [editUser, setEditUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({});
  const [userMsg, setUserMsg] = useState('');

  // state เลื่อนนัด
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [rescheduleMsg, setRescheduleMsg] = useState('');

  // state ปฏิเสธสลิป
  const [rejectModal, setRejectModal] = useState({ open: false, paymentId: null });
  const [rejectReason, setRejectReason] = useState('');

  // state จัดการ slot ของร้าน (admin)
  const [slotShop, setSlotShop] = useState(null);       // ร้านที่กำลังจัดการ slot
  const [shopSlots, setShopSlots] = useState([]);
  const [slotFrom, setSlotFrom] = useState('');
  const [rescheduleFrom, setRescheduleFrom] = useState('');
  const [slotForm, setSlotForm] = useState({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
  const [slotMsg, setSlotMsg] = useState('');

  // filter
  const [bookingFilter, setBookingFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const [statsRes, usersRes, shopsRes, bookingsRes, paymentsRes] = await Promise.all([
        api.get('/api/admin/stats'),
        api.get('/api/admin/users'),
        api.get('/api/admin/shops'),
        api.get('/api/admin/bookings'),
        api.get('/api/admin/payments'),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users);
      setShops(shopsRes.data.shops);
      setBookings(bookingsRes.data.bookings);
      setPayments(paymentsRes.data.payments);
    } catch { }
    finally { setLoading(false); }
  };

  // ===== ร้านค้า =====
  const toggleShop = async (shopId) => {
    try { await api.patch(`/api/admin/shops/${shopId}/toggle`); fetchAll(); } catch { }
  };

  const handleOpenEditShop = (shop) => {
    setEditShop(shop);
    setEditShopForm({
      name: shop.name || '',
      description: shop.description || '',
      category: shop.category || '',
      price: shop.price || '',
      bank_name: shop.bank_name || '',
      bank_account: shop.bank_account || '',
      bank_account_name: shop.bank_account_name || '',
    });
    setEditShopImage(null);
    setShopMsg('');
  };

  const handleSaveShop = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    Object.entries(editShopForm).forEach(([k, v]) => formData.append(k, v));
    if (editShopImage) formData.append('image', editShopImage);
    try {
      await api.put(`/api/admin/shops/${editShop.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setShopMsg('✅ แก้ไขร้านสำเร็จ');
      fetchAll();
      setTimeout(() => setEditShop(null), 1000);
    } catch (err) {
      setShopMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleDeleteShop = async (shopId, shopName) => {
    if (!confirm(`ยืนยันลบร้าน "${shopName}" ? ข้อมูลการจองทั้งหมดจะหายด้วย`)) return;
    try {
      await api.delete(`/api/admin/shops/${shopId}`);
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  const handleCreateShop = async (e) => {
    e.preventDefault();
    setCreateShopMsg('');
    const formData = new FormData();
    Object.entries(createShopForm).forEach(([k, v]) => formData.append(k, v));
    if (createShopImage) formData.append('image', createShopImage);
    try {
      await api.post('/api/shops', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setCreateShopMsg('✅ สร้างร้านสำเร็จ!');
      fetchAll();
      setTimeout(() => {
        setCreateShopOpen(false);
        setCreateShopForm({
          name: '', description: '', category: '', price: '',
          bank_name: '', bank_account: '', bank_account_name: '',
          line_contact_url: '', line_id: '', contact_phone: '', contact_note: '',
          owner_reminder_minutes: '30',
        });
        setCreateShopImage(null);
        setCreateShopMsg('');
      }, 1200);
    } catch (err) {
      setCreateShopMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  // ===== ผู้ใช้ =====
  const handleOpenEditUser = (user) => {
    setEditUser(user);
    setEditUserForm({ name: user.name || '', email: user.email || '', role: user.role || 'customer', phone: user.phone || '' });
    setUserMsg('');
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/api/admin/users/${editUser.id}`, editUserForm);
      setUserMsg('✅ แก้ไขสำเร็จ');
      fetchAll();
      setTimeout(() => setEditUser(null), 1000);
    } catch (err) {
      setUserMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleDeleteUser = async (userId, userName) => {
    if (!confirm(`ยืนยันลบผู้ใช้ "${userName}" ?`)) return;
    try {
      await api.delete(`/api/admin/users/${userId}`);
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // ===== สลิป =====
  const handleApprovePayment = async (paymentId) => {
    try {
      await api.patch(`/api/payments/${paymentId}/approve`);
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  const handleRejectPayment = async () => {
    try {
      await api.patch(`/api/payments/${rejectModal.paymentId}/reject`, { reason: rejectReason });
      setRejectModal({ open: false, paymentId: null });
      setRejectReason('');
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // ===== การจอง =====
  const handleUpdateBookingStatus = async (bookingId, status, booking = null) => {
    const label = { confirmed: 'ยืนยัน', canceled: 'ยกเลิก', completed: 'เสร็จสิ้น' }[status];
    const detail = booking
      ? `\n\nร้าน: ${booking.shop_name}\nลูกค้า: ${booking.customer_name}\nวันที่: ${booking.date} เวลา: ${String(booking.start_time).slice(0,5)} น.`
      : '';
    if (!confirm(`ยืนยัน${label}การจองนี้?${detail}`)) return;
    try {
      await api.patch(`/api/bookings/${bookingId}/status`, { status });
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // ===== จัดการ slot ของร้าน (admin) =====
  const handleOpenSlotManager = async (shop) => {
    setSlotShop(shop);
    setSlotMsg('');
    setSlotForm({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
    setSlotFrom('');
    await fetchShopSlots(shop.id, '');
  };

  const fetchShopSlots = async (shopId, from = slotFrom) => {
    try {
      // ดึง slot ที่ยังว่าง (future)
      const res = await api.get(`/api/admin/slots/${shopId}`, { params: { from: from || undefined } });
      setShopSlots(res.data.slots);
    } catch { setShopSlots([]); }
  };

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    setSlotMsg('');
    try {
      await api.post('/api/slots', { ...slotForm, shop_id: slotShop.id });
      setSlotMsg('✅ เพิ่มช่วงเวลาสำเร็จ');
      setSlotForm({ date: '', start_time: '', end_time: '', reminder_minutes: '60' });
      await fetchShopSlots(slotShop.id);
    } catch (err) {
      setSlotMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleDeleteSlot = async (slotId) => {
    if (!confirm('ยืนยันลบช่วงเวลานี้?')) return;
    try {
      await api.delete(`/api/slots/${slotId}`);
      await fetchShopSlots(slotShop.id);
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // ===== เลื่อนนัด =====
  const handleOpenReschedule = async (booking, from = '') => {
    setRescheduleBooking(booking);
    setRescheduleFrom(from);
    setRescheduleMsg('');
    setSlotsLoading(true);
    try {
      const res = await api.get(`/api/admin/slots/${booking.shop_id}`, { params: { from: from || undefined } });
      setAvailableSlots(res.data.slots);
    } catch {
      setAvailableSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const handleReschedule = async (newSlotId) => {
    try {
      await api.patch(`/api/bookings/${rescheduleBooking.id}/reschedule`, { new_slot_id: newSlotId });
      setRescheduleMsg('✅ เลื่อนนัดสำเร็จ!');
      fetchAll();
      setTimeout(() => setRescheduleBooking(null), 1200);
    } catch (err) {
      setRescheduleMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const THEME_COLORS    = ['#c9a227','#e74c3c','#9b59b6','#3498db','#27ae60','#e67e22','#1abc9c','#e91e63'];
  const THEME_BG_COLORS = ['#0a0a0a','#0a0a1a','#0a1a0a','#1a0a0a','#0d1b2a','#1a0a2a','#1a1a00','#0a1a1a'];

  const handleOpenTheme = (shop) => {
    setThemeShop(shop);
    setThemeForm({
      theme_primary:  shop.theme_primary  || '#c9a227',
      theme_bg_color: shop.theme_bg_color || '#0a0a0a',
      theme_bg_image: shop.theme_bg_image || '',
      banner_url:     shop.banner_url     || '',
      welcome_text:   shop.welcome_text   || '',
      _bgFile: null, _bannerFile: null,
    });
    setThemeMsg('');
  };

  const handleSaveTheme = async (e) => {
    e.preventDefault();
    setThemeMsg('');
    try {
      const fd = new FormData();
      fd.append('theme_primary',  themeForm.theme_primary);
      fd.append('theme_bg_color', themeForm.theme_bg_color);
      fd.append('welcome_text',   themeForm.welcome_text || '');
      if (themeForm._bgFile)     fd.append('theme_bg_image_file', themeForm._bgFile);
      else                       fd.append('theme_bg_image', themeForm.theme_bg_image || '');
      if (themeForm._bannerFile) fd.append('banner_url_file', themeForm._bannerFile);
      else                       fd.append('banner_url', themeForm.banner_url || '');
      await api.put(`/api/shops/${themeShop.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setThemeMsg('✅ บันทึกธีมสำเร็จ!');
      fetchAll();
      setTimeout(() => setThemeShop(null), 1200);
    } catch (err) {
      setThemeMsg('❌ ' + (err.response?.data?.message || 'เกิดข้อผิดพลาด'));
    }
  };

  const handleConnectLine = () => startLineLink();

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

  // ===== computed =====
  const reviewingCount = payments.filter(p => p.status === 'reviewing').length;
  const filteredBookings = bookingFilter === 'all' ? bookings : bookings.filter(b => b.status === bookingFilter);
  const filteredPayments = paymentFilter === 'all' ? payments : payments.filter(p => p.status === paymentFilter);

  const statusBadgeMap = {
    pending:   'badge-pending',
    confirmed: 'badge-confirmed',
    canceled:  'badge-canceled',
    completed: 'badge-confirmed',
    reviewing: 'badge-pending',
    paid:      'badge-confirmed',
    failed:    'badge-canceled',
    refunded:  'badge-canceled',
  };

  const tabs = [
    { key: 'stats',    label: '📊 สถิติ' },
    { key: 'bookings', label: `📅 การจอง (${bookings.length})` },
    { key: 'payments', label: `💳 สลิป${reviewingCount > 0 ? ` 🔴${reviewingCount}` : ` (${payments.length})`}` },
    { key: 'shops',    label: `🏪 ร้านค้า (${shops.length})` },
    { key: 'users',    label: `👥 สมาชิก (${users.length})` },
  ];

  const modalStyle = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
    display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
    zIndex: 1000,
  };
  const modalBoxStyle = {
    background: '#1a1a1a', border: '1px solid #2a2a2a',
    borderRadius: '12px 12px 0 0',
    padding: '1.5rem',
    width: '100%', maxWidth: '560px',
    maxHeight: '92vh', overflowY: 'auto',
  };

  return (
    <div className="container page">
      <h1 className="page-title">Admin Dashboard</h1>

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
              เชื่อม LINE เพื่อรับแจ้งเตือน<strong>ทุกร้านในระบบ</strong> — การจองใหม่, สลิปรออนุมัติ, อนุมัติสลิป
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
            ✅ เชื่อมต่อ LINE แล้ว — คุณจะได้รับแจ้งเตือนทุกร้านในระบบทาง LINE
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

      {/* ===== Stats Cards ===== */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          {[
            { label: 'ร้านทั้งหมด',    value: stats.total_shops,                                      icon: '🏪' },
            { label: 'รายได้รวม',      value: `฿${Number(stats.total_revenue || 0).toLocaleString()}`, icon: '💰' },
            { label: 'รออนุมัติสลิป', value: reviewingCount,                                          icon: '⏳' },
            ...stats.users.map(u => ({ label: u.role, value: u.count, icon: '👤' })),
          ].map((item, i) => (
            <div key={i} className="card" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.3rem' }}>{item.icon}</div>
              <div style={{ fontSize: '1.8rem', fontWeight: '700', color: '#c9a227' }}>{item.value}</div>
              <div style={{ color: '#a08050', fontSize: '0.85rem' }}>{item.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* ===== Tabs ===== */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`btn ${tab === t.key ? 'btn-gold' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ===== Tab: สถิติ ===== */}
      {tab === 'stats' && stats && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div className="card">
            <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>📦 สถานะการจอง</h3>
            {stats.bookings.length === 0
              ? <p style={{ color: '#a08050' }}>ยังไม่มีการจอง</p>
              : stats.bookings.map(b => (
                <div key={b.status} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span className={`badge badge-${b.status}`}>{b.status}</span>
                  <span style={{ color: '#f5d48e', fontWeight: '600' }}>{b.count} รายการ</span>
                </div>
              ))
            }
          </div>
          <div className="card">
            <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>👥 สมาชิกแยกตาม Role</h3>
            {stats.users.map(u => (
              <div key={u.role} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span className={`badge badge-${u.role === 'admin' ? 'canceled' : u.role === 'owner' ? 'pending' : 'confirmed'}`}>{u.role}</span>
                <span style={{ color: '#f5d48e', fontWeight: '600' }}>{u.count} คน</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Tab: การจอง ===== */}
      {tab === 'bookings' && (
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            {['all', 'pending', 'confirmed', 'canceled', 'completed'].map(f => (
              <button key={f} onClick={() => setBookingFilter(f)}
                className={`btn ${bookingFilter === f ? 'btn-gold' : 'btn-outline'}`}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                {f === 'all' ? 'ทั้งหมด' : f}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gap: '0.8rem' }}>
            {filteredBookings.length === 0 && (
              <p style={{ color: '#a08050', textAlign: 'center', padding: '2rem' }}>ไม่มีการจอง</p>
            )}
            {filteredBookings.map(b => (
              <div key={b.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.8rem' }}>
                  <div>
                    <p style={{ fontWeight: '600', marginBottom: '0.2rem' }}>🏪 {b.shop_name}</p>
                    <p style={{ color: '#a08050', fontSize: '0.85rem' }}>
                      👤 {b.customer_name}{b.customer_phone ? ` | 📞 ${b.customer_phone}` : ''}
                    </p>
                    <p style={{ color: '#a08050', fontSize: '0.85rem' }}>📅 {b.date} &nbsp;⏰ {b.start_time} – {b.end_time}</p>
                    {b.note && <p style={{ color: '#666', fontSize: '0.8rem' }}>💬 {b.note}</p>}
                    <p style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                      💳 สลิป:{' '}
                      <span className={`badge ${statusBadgeMap[b.payment_status] || 'badge-pending'}`} style={{ fontSize: '0.75rem' }}>
                        {b.payment_status || '-'}
                      </span>
                      {b.has_slip && (
                        <a href="#slip" onClick={(e) => { e.preventDefault(); openSlip(b.payment_id); }}
                          style={{ color: '#c9a227', marginLeft: '0.5rem', fontSize: '0.8rem' }}>
                          🖼️ ดูสลิป
                        </a>
                      )}
                    </p>
                    {b.payment_status === 'reviewing' && (
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem' }}>
                        <button onClick={() => handleApprovePayment(b.payment_id)}
                          className="btn btn-gold" style={{ padding: '0.25rem 0.7rem', fontSize: '0.78rem' }}>
                          ✅ อนุมัติสลิป
                        </button>
                        <button onClick={() => setRejectModal({ open: true, paymentId: b.payment_id })}
                          className="btn btn-danger" style={{ padding: '0.25rem 0.7rem', fontSize: '0.78rem' }}>
                          ❌ ปฏิเสธสลิป
                        </button>
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-end' }}>
                    <span className={`badge ${statusBadgeMap[b.status] || 'badge-pending'}`}>{b.status}</span>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {!['canceled', 'completed'].includes(b.status) && (
                        <button onClick={() => handleOpenReschedule(b)}
                          className="btn btn-outline" style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}>
                          📅 เลื่อนนัด
                        </button>
                      )}
                      {b.status === 'pending' && (
                        <button onClick={() => handleUpdateBookingStatus(b.id, 'confirmed', b)}
                          className="btn btn-gold" style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}>
                          ✅ ยืนยัน
                        </button>
                      )}
                      {b.status === 'confirmed' && (
                        <button onClick={() => handleUpdateBookingStatus(b.id, 'completed', b)}
                          className="btn btn-outline" style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}>
                          🏁 เสร็จสิ้น
                        </button>
                      )}
                      {!['canceled', 'completed'].includes(b.status) && (
                        <button onClick={() => handleUpdateBookingStatus(b.id, 'canceled', b)}
                          className="btn btn-danger" style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }}>
                          ❌ ยกเลิก
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Tab: สลิป/ชำระเงิน ===== */}
      {tab === 'payments' && (
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            {['all', 'reviewing', 'paid', 'pending', 'failed'].map(f => (
              <button key={f} onClick={() => setPaymentFilter(f)}
                className={`btn ${paymentFilter === f ? 'btn-gold' : 'btn-outline'}`}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                {f === 'all' ? 'ทั้งหมด' : f}
                {f === 'reviewing' && reviewingCount > 0 && (
                  <span style={{ marginLeft: '0.3rem', background: '#e74c3c', color: '#fff', borderRadius: '10px', padding: '0 5px', fontSize: '0.72rem' }}>
                    {reviewingCount}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gap: '0.8rem' }}>
            {filteredPayments.length === 0 && (
              <p style={{ color: '#a08050', textAlign: 'center', padding: '2rem' }}>ไม่มีข้อมูล</p>
            )}
            {filteredPayments.map(p => (
              <div key={p.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.8rem' }}>
                  <div>
                    <p style={{ fontWeight: '600', marginBottom: '0.2rem' }}>🏪 {p.shop_name}</p>
                    <p style={{ color: '#a08050', fontSize: '0.85rem' }}>👤 {p.customer_name}</p>
                    <p style={{ color: '#a08050', fontSize: '0.85rem' }}>📅 {p.date} &nbsp;⏰ {p.start_time}</p>
                    <p style={{ color: '#c9a227', fontSize: '0.9rem', fontWeight: '600', marginTop: '0.2rem' }}>
                      ฿{Number(p.amount).toLocaleString()}
                    </p>
                    {p.has_slip && (
                      <a href="#slip" onClick={(e) => { e.preventDefault(); openSlip(p.id); }}
                        style={{ color: '#c9a227', fontSize: '0.8rem', textDecoration: 'underline' }}>
                        🖼️ ดูสลิป
                      </a>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'flex-end' }}>
                    <span className={`badge ${statusBadgeMap[p.status] || 'badge-pending'}`}>{p.status}</span>
                    {p.status === 'reviewing' && (
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button onClick={() => handleApprovePayment(p.id)}
                          className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                          ✅ อนุมัติ
                        </button>
                        <button onClick={() => setRejectModal({ open: true, paymentId: p.id })}
                          className="btn btn-danger" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                          ❌ ปฏิเสธ
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Tab: ร้านค้า ===== */}
      {tab === 'shops' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={() => { setCreateShopOpen(true); setCreateShopMsg(''); }}
              className="btn btn-gold"
              style={{ padding: '0.5rem 1.2rem', fontSize: '0.9rem' }}>
              ➕ สร้างร้านค้าใหม่
            </button>
          </div>
          {shops.map(shop => (
            <div key={shop.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <p style={{ fontWeight: '600' }}>{shop.name}</p>
                  <p style={{ color: '#a08050', fontSize: '0.85rem' }}>เจ้าของ: {shop.owner_name} ({shop.owner_email})</p>
                  <p style={{ color: '#a08050', fontSize: '0.85rem' }}>{shop.category} | ฿{Number(shop.price).toLocaleString()}</p>
                  {shop.bank_name && (
                    <p style={{ color: '#666', fontSize: '0.8rem' }}>🏦 {shop.bank_name} | {shop.bank_account}</p>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`badge ${shop.is_active ? 'badge-confirmed' : 'badge-canceled'}`}>
                    {shop.is_active ? 'เปิด' : 'ปิด'}
                  </span>
                  <button onClick={() => toggleShop(shop.id)}
                    className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                    {shop.is_active ? 'ปิดร้าน' : 'เปิดร้าน'}
                  </button>
                  <button onClick={() => handleOpenEditShop(shop)}
                    className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                    ✏️ แก้ไข
                  </button>
                  <button onClick={() => handleOpenTheme(shop)}
                    className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                    🎨 ธีม
                  </button>
                  <button onClick={() => handleOpenSlotManager(shop)}
                    className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                    🕐 จัดการเวลา
                  </button>
                  <button onClick={() => handleDeleteShop(shop.id, shop.name)}
                    className="btn btn-danger" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                    🗑️ ลบ
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===== Tab: สมาชิก ===== */}
      {tab === 'users' && (
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {users.map(user => (
            <div key={user.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.8rem' }}>
              <div>
                <span style={{ fontWeight: '600' }}>{user.name}</span>
                <span style={{ color: '#a08050', fontSize: '0.85rem', marginLeft: '1rem' }}>{user.email}</span>
                {user.phone && <span style={{ color: '#666', fontSize: '0.8rem', marginLeft: '0.5rem' }}>📞 {user.phone}</span>}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className={`badge badge-${user.role === 'admin' ? 'canceled' : user.role === 'owner' ? 'pending' : 'confirmed'}`}>
                  {user.role}
                </span>
                <span style={{ color: '#555', fontSize: '0.75rem' }}>
                  {new Date(user.created_at).toLocaleDateString('th-TH', { timeZone: TIME_ZONE })}
                </span>
                <button onClick={() => handleOpenEditUser(user)}
                  className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                  ✏️ แก้ไข
                </button>
                <button onClick={() => handleDeleteUser(user.id, user.name)}
                  className="btn btn-danger" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                  🗑️ ลบ
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===== Modal เลื่อนนัด ===== */}
      {rescheduleBooking && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setRescheduleBooking(null)}>
          <div style={modalBoxStyle}>
            <h2 style={{ marginBottom: '0.5rem', fontSize: '1.1rem' }}>📅 เลื่อนนัด</h2>
            <p style={{ color: '#a08050', fontSize: '0.85rem', marginBottom: '1rem' }}>
              ร้าน: {rescheduleBooking.shop_name} | ลูกค้า: {rescheduleBooking.customer_name}<br />
              นัดเดิม: {rescheduleBooking.date} {rescheduleBooking.start_time}
            </p>
            {rescheduleMsg && (
              <div className={`alert ${rescheduleMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>
                {rescheduleMsg}
              </div>
            )}
            <SlotFromDate value={rescheduleFrom} onChange={(d) => handleOpenReschedule(rescheduleBooking, d)} />
            {slotsLoading ? (
              <div className="spinner" />
            ) : availableSlots.length === 0 ? (
              <p style={{ color: '#a08050', textAlign: 'center', padding: '1rem' }}>ไม่มีช่วงเวลาว่างในร้านนี้</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.5rem', maxHeight: '55vh', overflowY: 'auto' }}>
                {availableSlots.map(slot => (
                  <div key={slot.id} style={{
                    background: '#111', border: '1px solid #2a2a2a', borderRadius: '8px',
                    padding: '0.8rem 1rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}>
                    <span style={{ color: '#f5d48e', fontSize: '0.9rem' }}>
                      📅 {slot.date} &nbsp; ⏰ {slot.start_time} – {slot.end_time}
                    </span>
                    <button onClick={() => handleReschedule(slot.id)}
                      className="btn btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}>
                      เลือก
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button className="btn btn-outline" style={{ width: '100%', marginTop: '1rem' }}
              onClick={() => setRescheduleBooking(null)}>
              ปิด
            </button>
          </div>
        </div>
      )}

      {/* ===== Modal ปฏิเสธสลิป ===== */}
      {rejectModal.open && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setRejectModal({ open: false, paymentId: null })}>
          <div style={{ ...modalBoxStyle, maxWidth: '420px' }}>
            <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>❌ ปฏิเสธสลิป</h2>
            <div className="form-group">
              <label className="form-label">เหตุผล (ไม่บังคับ)</label>
              <textarea className="form-input" rows="3"
                placeholder="เช่น สลิปไม่ชัด, ยอดเงินไม่ตรง..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '0.8rem' }}>
              <button className="btn btn-danger" style={{ flex: 1 }} onClick={handleRejectPayment}>
                ยืนยันปฏิเสธ
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }}
                onClick={() => setRejectModal({ open: false, paymentId: null })}>
                ยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Modal แก้ไขร้าน ===== */}
      {editShop && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setEditShop(null)}>
          <div style={modalBoxStyle}>
            <h2 style={{ marginBottom: '1.5rem', fontSize: '1.2rem' }}>✏️ แก้ไขร้าน: {editShop.name}</h2>
            {shopMsg && <div className={`alert ${shopMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{shopMsg}</div>}
            <form onSubmit={handleSaveShop}>
              {[
                { name: 'name',              label: 'ชื่อร้าน' },
                { name: 'price',             label: 'ราคา (บาท)', type: 'number' },
                { name: 'bank_name',         label: 'ธนาคาร' },
                { name: 'bank_account',      label: 'เลขบัญชี' },
                { name: 'bank_account_name', label: 'ชื่อบัญชี' },
              ].map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label}</label>
                  <input type={field.type || 'text'} className="form-input"
                    value={editShopForm[field.name] || ''}
                    onChange={(e) => setEditShopForm(p => ({ ...p, [field.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">ประเภทร้าน</label>
                <select className="form-input"
                  value={editShopForm.category || ''}
                  onChange={(e) => setEditShopForm(p => ({ ...p, category: e.target.value }))}>
                  <option value="">— เลือกประเภท —</option>
                  {SHOP_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">คำอธิบายร้าน</label>
                <textarea className="form-input" rows="3"
                  value={editShopForm.description || ''}
                  onChange={(e) => setEditShopForm(p => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">รูปหน้าปกร้าน (เว้นว่างถ้าไม่เปลี่ยน)</label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setEditShopImage(e.target.files[0])} />
              </div>
              <div style={{ display: 'flex', gap: '0.8rem' }}>
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>💾 บันทึก</button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setEditShop(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Modal แก้ไขผู้ใช้ ===== */}
      {editUser && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setEditUser(null)}>
          <div style={modalBoxStyle}>
            <h2 style={{ marginBottom: '1.5rem', fontSize: '1.2rem' }}>✏️ แก้ไขผู้ใช้: {editUser.name}</h2>
            {userMsg && <div className={`alert ${userMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{userMsg}</div>}
            <form onSubmit={handleSaveUser}>
              {[
                { name: 'name',  label: 'ชื่อ' },
                { name: 'email', label: 'อีเมล', type: 'email' },
                { name: 'phone', label: 'เบอร์โทร' },
              ].map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label}</label>
                  <input type={field.type || 'text'} className="form-input"
                    value={editUserForm[field.name] || ''}
                    onChange={(e) => setEditUserForm(p => ({ ...p, [field.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">Role</label>
                <select className="form-input"
                  value={editUserForm.role}
                  onChange={(e) => setEditUserForm(p => ({ ...p, role: e.target.value }))}>
                  <option value="customer">customer — ลูกค้า</option>
                  <option value="owner">owner — เจ้าของร้าน</option>
                  <option value="admin">admin — ผู้ดูแลระบบ</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: '0.8rem' }}>
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>💾 บันทึก</button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setEditUser(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Modal จัดการเวลา (Slot Manager) ===== */}
      {slotShop && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setSlotShop(null)}>
          <div style={{ ...modalBoxStyle, maxWidth: '600px' }}>
            <h2 style={{ marginBottom: '0.3rem', fontSize: '1.1rem' }}>🕐 จัดการเวลา — {slotShop.name}</h2>
            <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>เพิ่มหรือลบช่วงเวลาการจองของร้านนี้</p>

            {slotMsg && (
              <div className={`alert ${slotMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`} style={{ marginBottom: '1rem' }}>
                {slotMsg}
              </div>
            )}

            {/* Form เพิ่ม slot */}
            <form onSubmit={handleCreateSlot} style={{ marginBottom: '1.2rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem', marginBottom: '0.6rem' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>วันที่</label>
                  <input type="date" className="form-input"
                    min={todayBangkok()}
                    value={slotForm.date}
                    onChange={(e) => setSlotForm(p => ({ ...p, date: e.target.value }))}
                    required />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>เวลาเริ่ม</label>
                  <input type="time" className="form-input"
                    value={slotForm.start_time}
                    onChange={(e) => setSlotForm(p => ({ ...p, start_time: e.target.value }))}
                    required />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>เวลาสิ้นสุด</label>
                  <input type="time" className="form-input"
                    value={slotForm.end_time}
                    onChange={(e) => setSlotForm(p => ({ ...p, end_time: e.target.value }))}
                    required />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                <label className="form-label" style={{ fontSize: '0.8rem' }}>แจ้งเตือนล่วงหน้า</label>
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
              <button type="submit" className="btn btn-gold" style={{ width: '100%' }}>
                ➕ เพิ่มช่วงเวลา
              </button>
            </form>

            {/* รายการ slot ที่ว่าง */}
            <h3 style={{ fontSize: '0.9rem', color: '#c9a227', marginBottom: '0.5rem' }}>
              🟢 ช่วงเวลาที่ว่าง ({shopSlots.length})
            </h3>
            <SlotFromDate value={slotFrom} onChange={(d) => { setSlotFrom(d); fetchShopSlots(slotShop.id, d); }} />
            {shopSlots.length === 0 ? (
              <p style={{ color: '#a08050', fontSize: '0.85rem', marginBottom: '1rem' }}>ไม่มีช่วงเวลาว่าง</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.4rem', maxHeight: '35vh', overflowY: 'auto', marginBottom: '1rem' }}>
                {shopSlots.map(slot => (
                  <div key={slot.id} style={{
                    background: '#111', border: '1px solid #2a2a2a', borderRadius: '6px',
                    padding: '0.5rem 0.8rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}>
                    <span style={{ fontSize: '0.88rem', color: '#f5d48e' }}>
                      📅 {slot.date} &nbsp; ⏰ {slot.start_time?.slice(0,5)} – {slot.end_time?.slice(0,5)}
                    </span>
                    <button onClick={() => handleDeleteSlot(slot.id)}
                      style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button className="btn btn-outline" style={{ width: '100%' }}
              onClick={() => setSlotShop(null)}>
              ปิด
            </button>
          </div>
        </div>
      )}


      {/* ===== Modal ตกแต่งธีมร้าน ===== */}
      {themeShop && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setThemeShop(null)}>
          <div style={{ ...modalBoxStyle, maxWidth: '520px' }}>
            <h2 style={{ marginBottom: '0.3rem', fontSize: '1.1rem' }}>🎨 ตกแต่งธีม — {themeShop.name}</h2>
            <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>ปรับแต่งสีและรูปแบบหน้าร้าน</p>
            {themeMsg && <div className={`alert ${themeMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>{themeMsg}</div>}
            <form onSubmit={handleSaveTheme}>

              <div className="form-group">
                <label className="form-label">🎨 สีหลักของร้าน</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <input type="color" value={themeForm.theme_primary || '#c9a227'}
                    onChange={(e) => setThemeForm(p => ({ ...p, theme_primary: e.target.value }))}
                    style={{ width: '48px', height: '40px', padding: '2px', borderRadius: '6px', border: '1px solid #2a2a2a', background: '#1a1a1a', cursor: 'pointer' }} />
                  <input type="text" className="form-input" value={themeForm.theme_primary || ''}
                    onChange={(e) => setThemeForm(p => ({ ...p, theme_primary: e.target.value }))}
                    placeholder="#c9a227" style={{ maxWidth: '120px' }} />
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                  {THEME_COLORS.map(c => (
                    <button key={c} type="button" onClick={() => setThemeForm(p => ({ ...p, theme_primary: c }))}
                      style={{ width: '28px', height: '28px', borderRadius: '50%', background: c, border: themeForm.theme_primary === c ? '3px solid #fff' : '2px solid transparent', cursor: 'pointer' }} />
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">🌑 สีพื้นหลัง</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <input type="color" value={themeForm.theme_bg_color || '#0a0a0a'}
                    onChange={(e) => setThemeForm(p => ({ ...p, theme_bg_color: e.target.value }))}
                    style={{ width: '48px', height: '40px', padding: '2px', borderRadius: '6px', border: '1px solid #2a2a2a', background: '#1a1a1a', cursor: 'pointer' }} />
                  <input type="text" className="form-input" value={themeForm.theme_bg_color || ''}
                    onChange={(e) => setThemeForm(p => ({ ...p, theme_bg_color: e.target.value }))}
                    placeholder="#0a0a0a" style={{ maxWidth: '120px' }} />
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                  {THEME_BG_COLORS.map(c => (
                    <button key={c} type="button" onClick={() => setThemeForm(p => ({ ...p, theme_bg_color: c }))}
                      style={{ width: '28px', height: '28px', borderRadius: '50%', background: c, border: themeForm.theme_bg_color === c ? '3px solid #fff' : '2px solid #555', cursor: 'pointer' }} />
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">🖼 รูปพื้นหลัง <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setThemeForm(p => ({ ...p, _bgFile: e.target.files[0] }))} />
                {themeForm.theme_bg_image && !themeForm._bgFile && (
                  <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <img src={themeForm.theme_bg_image} alt="bg" style={{ width: '60px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                    <button type="button" onClick={() => setThemeForm(p => ({ ...p, theme_bg_image: '' }))}
                      style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '0.8rem' }}>✕ ลบ</button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">🏷 รูป Banner <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setThemeForm(p => ({ ...p, _bannerFile: e.target.files[0] }))} />
                {themeForm.banner_url && !themeForm._bannerFile && (
                  <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <img src={themeForm.banner_url} alt="banner" style={{ width: '80px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                    <button type="button" onClick={() => setThemeForm(p => ({ ...p, banner_url: '' }))}
                      style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '0.8rem' }}>✕ ลบ</button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">💬 ข้อความต้อนรับ <span style={{ color: '#666', fontWeight: 400 }}>(ไม่บังคับ)</span></label>
                <textarea className="form-input" rows="2"
                  placeholder="เช่น ✨ ยินดีต้อนรับสู่ร้านดูดวง"
                  value={themeForm.welcome_text || ''}
                  onChange={(e) => setThemeForm(p => ({ ...p, welcome_text: e.target.value }))} />
              </div>

              <div style={{
                background: themeForm.theme_bg_color, border: `2px solid ${themeForm.theme_primary}`,
                borderRadius: '8px', padding: '0.8rem', marginBottom: '1rem',
              }}>
                <p style={{ color: themeForm.theme_primary, fontWeight: 'bold', fontSize: '0.82rem', marginBottom: '0.3rem' }}>ตัวอย่างธีม</p>
                {themeForm.welcome_text && <p style={{ color: '#f0e6cc', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{themeForm.welcome_text}</p>}
                <button type="button" style={{ background: themeForm.theme_primary, color: '#000', border: 'none', borderRadius: '6px', padding: '0.3rem 0.8rem', fontWeight: '600', fontSize: '0.82rem' }}>🔮 จองเลย</button>
              </div>

              <div style={{ display: 'flex', gap: '0.8rem' }}>
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>💾 บันทึกธีม</button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }} onClick={() => setThemeShop(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Modal สร้างร้านค้าใหม่ ===== */}
      {createShopOpen && (
        <div style={modalStyle} onClick={(e) => e.target === e.currentTarget && setCreateShopOpen(false)}>
          <div style={{ ...modalBoxStyle, maxWidth: '580px' }}>
            <h2 style={{ marginBottom: '0.3rem', fontSize: '1.2rem' }}>➕ สร้างร้านค้าใหม่</h2>
            <p style={{ color: '#a08050', fontSize: '0.82rem', marginBottom: '1.2rem' }}>กรอกข้อมูลร้านค้าให้ครบถ้วน</p>
            {createShopMsg && (
              <div className={`alert ${createShopMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`}>
                {createShopMsg}
              </div>
            )}
            <form onSubmit={handleCreateShop}>
              {/* ข้อมูลพื้นฐาน */}
              <p style={{ color: '#c9a227', fontSize: '0.85rem', fontWeight: '600', marginBottom: '0.6rem' }}>📋 ข้อมูลร้าน</p>
              {[
                { name: 'name',        label: 'ชื่อร้าน *',         required: true },
                { name: 'price',       label: 'ราคา (บาท)',          type: 'number' },
                { name: 'bank_name',   label: 'ธนาคาร' },
                { name: 'bank_account',      label: 'เลขบัญชี' },
                { name: 'bank_account_name', label: 'ชื่อบัญชี' },
              ].map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label}</label>
                  <input type={field.type || 'text'} className="form-input"
                    required={field.required}
                    value={createShopForm[field.name] || ''}
                    onChange={(e) => setCreateShopForm(p => ({ ...p, [field.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">ประเภทร้าน</label>
                <select className="form-input"
                  value={createShopForm.category || ''}
                  onChange={(e) => setCreateShopForm(p => ({ ...p, category: e.target.value }))}>
                  <option value="">— เลือกประเภท —</option>
                  {SHOP_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">คำอธิบายร้าน</label>
                <textarea className="form-input" rows="3"
                  value={createShopForm.description || ''}
                  onChange={(e) => setCreateShopForm(p => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">รูปหน้าปกร้าน</label>
                <input type="file" accept="image/*" className="form-input"
                  onChange={(e) => setCreateShopImage(e.target.files[0])} />
              </div>

              {/* ข้อมูลติดต่อ */}
              <p style={{ color: '#c9a227', fontSize: '0.85rem', fontWeight: '600', margin: '1rem 0 0.6rem' }}>📞 ข้อมูลติดต่อ</p>
              {[
                { name: 'line_contact_url', label: 'ลิงก์ LINE ร้าน * (https://...)', required: true, placeholder: 'https://line.me/...' },
                { name: 'line_id',          label: 'LINE ID ร้าน *',                 required: true, placeholder: '@yourshop' },
                { name: 'contact_phone',    label: 'เบอร์โทรร้าน *',                required: true, placeholder: '08x-xxx-xxxx' },
              ].map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label">{field.label}</label>
                  <input type="text" className="form-input"
                    required={field.required}
                    placeholder={field.placeholder || ''}
                    value={createShopForm[field.name] || ''}
                    onChange={(e) => setCreateShopForm(p => ({ ...p, [field.name]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group">
                <label className="form-label">คำแนะนำการติดต่อ *</label>
                <textarea className="form-input" rows="2" required
                  placeholder="เช่น ติดต่อผ่าน LINE หรือโทรในเวลาทำการ 9:00-18:00"
                  value={createShopForm.contact_note || ''}
                  onChange={(e) => setCreateShopForm(p => ({ ...p, contact_note: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">แจ้งเตือนเจ้าของร้านล่วงหน้า</label>
                <select className="form-input"
                  value={createShopForm.owner_reminder_minutes}
                  onChange={(e) => setCreateShopForm(p => ({ ...p, owner_reminder_minutes: e.target.value }))}>
                  <option value="30">30 นาทีก่อน</option>
                  <option value="60">1 ชั่วโมงก่อน</option>
                  <option value="120">2 ชั่วโมงก่อน</option>
                  <option value="180">3 ชั่วโมงก่อน</option>
                  <option value="1440">1 วันก่อน</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.8rem', marginTop: '0.5rem' }}>
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>
                  ➕ สร้างร้านค้า
                </button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setCreateShopOpen(false)}>
                  ยกเลิก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}