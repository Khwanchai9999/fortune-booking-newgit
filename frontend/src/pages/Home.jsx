// ===================================================
// pages/Home.jsx
// หน้าหลัก - แสดงรายการร้านดูดวงทั้งหมด
// ===================================================

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { FILTER_CATEGORIES } from '../constants/shopCategories';

// ใช้ FILTER_CATEGORIES จาก shared constants แทน hardcode ซ้ำ
const CATEGORIES = FILTER_CATEGORIES;

export default function Home() {
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('ทั้งหมด');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchShops();
  }, [category]);

  const fetchShops = async () => {
    try {
      setLoading(true);
      setError('');
      const params = category !== 'ทั้งหมด' ? { category } : {};
      const res = await api.get('/api/shops', { params });
      setShops(res.data.shops);
    } catch (err) {
      setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <div style={{
        background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1000 50%, #0a0a0a 100%)',
        padding: 'clamp(2.5rem, 8vw, 5rem) clamp(1.25rem, 5vw, 3rem)',
        textAlign: 'center',
        borderBottom: '1px solid #2a2a2a',
      }}>
        <div style={{ fontSize: 'clamp(2.5rem, 8vw, 4rem)', marginBottom: '1rem' }}>🔮</div>
        <h1 style={{ fontSize: 'clamp(1.6rem, 5vw, 2.8rem)', marginBottom: '1rem', lineHeight: 1.2 }}>
          จองคิวดูดวง
        </h1>
        <p style={{ color: '#a08050', fontSize: 'clamp(0.9rem, 3vw, 1.1rem)', maxWidth: '500px', margin: '0 auto 2rem' }}>
          ค้นพบหมอดูที่ใช่สำหรับคุณ จองคิวง่ายๆ ได้เลยทันที
        </p>
        <div style={{ color: '#c9a227', letterSpacing: '0.5rem', fontSize: '1.2rem' }}>✦ ✦ ✦</div>
      </div>

      {/* Content */}
      <div className="container page">

        {/* Filter ประเภท — scroll แนวนอนบนมือถือ */}
        <div className="filter-scroll" style={{ marginBottom: '1.5rem' }}>
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`btn ${category === cat ? 'btn-gold' : 'btn-outline'}`}
              style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', flexShrink: 0 }}
            >
              {cat}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading && <div className="spinner" />}

        {!loading && !error && shops.length === 0 && (
          <div style={{ textAlign: 'center', padding: '4rem', color: '#a08050' }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🌙</div>
            <p>ยังไม่มีร้านในประเภทนี้</p>
          </div>
        )}

        <div className="grid-3">
          {shops.map(shop => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ===== Component การ์ดร้าน =====
function ShopCard({ shop }) {
  return (
    <div className="card" style={{ cursor: 'pointer' }}>
      {/* รูปร้าน */}
      <div style={{
        height: '160px',
        borderRadius: '8px',
        marginBottom: '1rem',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, #1a1000, #2a1a00)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {shop.image_url ? (
          <img
            src={shop.image_url.startsWith('http') ? shop.image_url : `${import.meta.env.VITE_API_URL}${shop.image_url}`} // ← แก้แล้ว
            alt={shop.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span style={{ fontSize: '4rem' }}>🔮</span>
        )}
      </div>

      {/* ข้อมูลร้าน */}
      <div style={{ marginBottom: '0.5rem' }}>
        <span style={{
          fontSize: '0.75rem',
          color: '#c9a227',
          background: '#1a1000',
          padding: '0.2rem 0.6rem',
          borderRadius: '999px',
          border: '1px solid #2a1a00',
        }}>
          {shop.category || 'ดูดวงทั่วไป'}
        </span>
      </div>

      <h3 style={{ fontSize: '1.1rem', marginBottom: '0.3rem' }}>{shop.name}</h3>
      <p style={{ color: '#a08050', fontSize: '0.85rem', marginBottom: '1rem', lineHeight: 1.4 }}>
        {shop.description ? shop.description.slice(0, 80) + '...' : 'ร้านดูดวงคุณภาพ'}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#f5d48e', fontWeight: '600' }}>
          ฿{Number(shop.price).toLocaleString()}
        </span>
        <Link to={`/shop/${shop.id}`} className="btn btn-gold" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}>
          จองเลย →
        </Link>
      </div>
    </div>
  );
}