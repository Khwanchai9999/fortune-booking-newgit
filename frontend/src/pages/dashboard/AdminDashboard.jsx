// ===================================================
// pages/dashboard/AdminDashboard.jsx
// หน้า Dashboard สำหรับ Admin
// ===================================================

import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { SHOP_CATEGORIES } from '../../constants/shopCategories';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [shops, setShops] = useState([]);
  const [tab, setTab] = useState('stats');
  const [loading, setLoading] = useState(true);

  // state แก้ไขร้าน
  const [editShop, setEditShop] = useState(null);
  const [editShopForm, setEditShopForm] = useState({});
  const [editShopImage, setEditShopImage] = useState(null);
  const [shopMsg, setShopMsg] = useState('');

  // state แก้ไขผู้ใช้
  const [editUser, setEditUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({});
  const [userMsg, setUserMsg] = useState('');

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const [statsRes, usersRes, shopsRes] = await Promise.all([
        api.get('/api/admin/stats'),
        api.get('/api/admin/users'),
        api.get('/api/admin/shops'),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users);
      setShops(shopsRes.data.shops);
    } catch { }
    finally { setLoading(false); }
  };

  // เปิด/ปิดร้าน
  const toggleShop = async (shopId) => {
    try {
      await api.patch(`/api/admin/shops/${shopId}/toggle`);
      fetchAll();
    } catch { }
  };

  // เปิด modal แก้ไขร้าน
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

  // บันทึกแก้ไขร้าน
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

  // ลบร้าน
  const handleDeleteShop = async (shopId, shopName) => {
    if (!confirm(`ยืนยันลบร้าน "${shopName}" ? ข้อมูลการจองทั้งหมดจะหายด้วย`)) return;
    try {
      await api.delete(`/api/admin/shops/${shopId}`);
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  // เปิด modal แก้ไขผู้ใช้
  const handleOpenEditUser = (user) => {
    setEditUser(user);
    setEditUserForm({
      name: user.name || '',
      email: user.email || '',
      role: user.role || 'customer',
      phone: user.phone || '',
    });
    setUserMsg('');
  };

  // บันทึกแก้ไขผู้ใช้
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

  // ลบผู้ใช้
  const handleDeleteUser = async (userId, userName) => {
    if (!confirm(`ยืนยันลบผู้ใช้ "${userName}" ?`)) return;
    try {
      await api.delete(`/api/admin/users/${userId}`);
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.message || 'เกิดข้อผิดพลาด');
    }
  };

  if (loading) return <div className="spinner" />;

  const modalStyle = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
    display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
    zIndex: 1000, padding: '0',
  };
  const modalBoxStyle = {
    background: '#1a1a1a', border: '1px solid #2a2a2a',
    borderRadius: '12px 12px 0 0',  /* slide up จากด้านล่างบนมือถือ */
    padding: '1.5rem',
    width: '100%', maxWidth: '560px',
    maxHeight: '92vh', overflowY: 'auto',
  };

  return (
    <div className="container page">
      <h1 className="page-title">Admin Dashboard</h1>

      {/* Stats Cards */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          {[
            { label: 'ร้านทั้งหมด', value: stats.total_shops, icon: '🏪' },
            { label: 'รายได้รวม', value: `฿${Number(stats.total_revenue || 0).toLocaleString()}`, icon: '💰' },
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

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
        {['stats', 'shops', 'users'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`btn ${tab === t ? 'btn-gold' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1.2rem' }}>
            {{ stats: '📊 สถิติ', shops: `🏪 ร้านค้า (${shops.length})`, users: `👥 สมาชิก (${users.length})` }[t]}
          </button>
        ))}
      </div>

      {/* Tab: สถิติ */}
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

      {/* Tab: ร้านค้า */}
      {tab === 'shops' && (
        <div className="scroll-x" style={{ display: 'grid', gap: '1rem' }}>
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

      {/* Tab: สมาชิก */}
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
                  {new Date(user.created_at).toLocaleDateString('th-TH')}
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

              {/* ✅ Category เป็น select */}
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
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>
                  💾 บันทึก
                </button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setEditShop(null)}>
                  ยกเลิก
                </button>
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
                <button type="submit" className="btn btn-gold" style={{ flex: 1, padding: '0.8rem' }}>
                  💾 บันทึก
                </button>
                <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.8rem' }}
                  onClick={() => setEditUser(null)}>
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