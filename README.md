# 🔮 Fortune Booking - เว็บจองคิวดูดวง

## วิธีติดตั้งและรันโปรเจกต์

---

## ขั้นที่ 1: ตั้งค่าฐานข้อมูล (Supabase)

1. ไปที่ [supabase.com](https://supabase.com) → สมัครบัญชีด้วย GitHub
2. กด **New Project** → ตั้งชื่อ → ตั้ง password
3. ไปที่เมนู **SQL Editor** → คัดลอกโค้ดจาก `backend/src/db/schema.sql` ทั้งหมด → กด Run
4. ไปที่ **Settings → Database** → คัดลอก **Connection String** (Transaction mode)

---

## ขั้นที่ 2: ตั้งค่า Backend

```bash
# เข้าโฟลเดอร์ backend
cd backend

# ติดตั้ง dependencies
npm install

# คัดลอกไฟล์ .env
cp .env.example .env
```

**เปิดไฟล์ `.env` แล้วใส่ค่าจริง:**
```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@...supabase.co:5432/postgres
JWT_SECRET=สร้างด้วย node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
LINE_CHANNEL_TOKEN=token จาก LINE Developers
FRONTEND_URL=http://localhost:5173
```

**สร้างโฟลเดอร์ uploads:**
```bash
mkdir -p uploads/shops uploads/slips
```

**รัน Backend:**
```bash
npm run dev
```

✅ เปิด http://localhost:5000 ถ้าเห็น `{"message":"🔮 Fortune Booking API ทำงานอยู่!"}` แสดงว่าสำเร็จ

---

## ขั้นที่ 3: ตั้งค่า Frontend

```bash
# เข้าโฟลเดอร์ frontend
cd frontend

# ติดตั้ง dependencies
npm install

# คัดลอกไฟล์ .env
cp .env.example .env
```

**เปิดไฟล์ `.env` ใส่:**
```env
VITE_API_URL=http://localhost:5000
```

**รัน Frontend:**
```bash
npm run dev
```

✅ เปิด http://localhost:5173 เพื่อดูเว็บ

---

## บัญชี Admin เริ่มต้น

```
Email: admin@fortune.com
Password: admin1234
```
⚠️ เปลี่ยนรหัสผ่านทันทีหลัง deploy!

---

## OWASP Top 10 ที่ครอบคลุม

| ข้อ | ชื่อ | วิธีที่ใช้ |
|-----|------|-----------|
| A01 | Broken Access Control | ตรวจ role + owner_id ทุก API |
| A02 | Cryptographic Failures | bcrypt hash password, JWT secret |
| A03 | Injection | Parameterized query ทุก SQL |
| A05 | Security Misconfiguration | Helmet, CORS จำกัด origin, กรองไฟล์ |
| A07 | Authentication Failures | JWT + Rate limiter login |

---

## Deploy

- **Frontend** → [vercel.com](https://vercel.com) (เชื่อม GitHub repo)
- **Backend** → [render.com](https://render.com) (เชื่อม GitHub repo)
- **Database** → ใช้ Supabase ที่ตั้งไว้แล้ว

⚠️ อย่าลืมใส่ Environment Variables ใน Vercel และ Render dashboard
