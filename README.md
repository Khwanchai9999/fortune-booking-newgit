# 🔮 Fortune Booking - เว็บจองคิวดูดวง

React + Vite (frontend) · Express (backend) · PostgreSQL บน Neon · LINE · Cloudinary · Brevo

## เว็บทำงานยังไง

### ผู้ใช้ 3 ประเภท

| ประเภท | ทำอะไรได้ |
|---|---|
| ลูกค้า | ดูร้าน จองคิว แนบสลิป เลื่อนนัด ยกเลิก |
| เจ้าของร้าน | แก้ข้อมูลและธีมร้าน เปิดช่วงเวลา ตรวจสลิป จัดการการจอง |
| แอดมิน | ดูสถิติ จัดการร้าน สมาชิก การจอง และสลิปทั้งระบบ |

เข้าสู่ระบบได้ด้วยอีเมลหรือ LINE และรีเซ็ตรหัสผ่านทางอีเมลได้

### ขั้นตอนการจอง

1. เจ้าของร้านเปิดช่วงเวลาว่าง
2. ลูกค้าเลือกร้าน วัน และเวลา แล้วกดจอง (รอยืนยัน)
3. ลูกค้าโอนเงินและแนบสลิป (รอตรวจสลิป)
4. ร้านหรือแอดมินตรวจสลิป อนุมัติแล้วการจองจะยืนยัน ถ้าปฏิเสธ ลูกค้าแนบใหม่ได้
5. ดูดวงเสร็จ ร้านกดเสร็จสิ้น

ช่วงเวลาหนึ่งจองได้คนเดียว จองย้อนหลังไม่ได้ และเมื่อยกเลิก ช่วงเวลาจะกลับมาว่าง

### การแจ้งเตือน

แจ้งในเว็บและทาง LINE เมื่อมีการจอง แนบสลิป ตรวจสลิป เลื่อนนัด หรือยกเลิก
ระบบยังเตือนก่อนถึงเวลานัด และส่งข้อมูลติดต่อร้านให้ลูกค้าเมื่อถึงเวลา

## ใช้บริการอะไร เพราะอะไร

| บริการ | ใช้ทำอะไร | ทำไมถึงใช้ |
|---|---|---|
| Vercel | หน้าเว็บ (React) | deploy อัตโนมัติเมื่อ push เข้า `main` |
| Render | API (Express) | รันเป็น server ต่อเนื่อง จึงตั้งงานแจ้งเตือนที่เช็กเวลาทุกนาทีได้ (แบบฟรีหลับเมื่อไม่มีคนเรียก 15 นาที) |
| Neon | ฐานข้อมูล PostgreSQL | ใช้แทน Supabase ที่เต็ม และมีแพ็กเกจฟรี |
| Cloudinary | รูปร้านและสลิป | ไฟล์บนเครื่อง Render แบบฟรีหายเมื่อรีสตาร์ต |
| LINE | ล็อกอินและแจ้งเตือน | ลูกค้าใช้อยู่แล้ว ไม่ต้องลงแอปเพิ่ม |
| Brevo | อีเมลรีเซ็ตรหัสผ่าน | ส่งอีเมลผ่าน API ได้ |

> **ประหยัดโควตา Neon:** งานแจ้งเตือนอ่านฐานข้อมูลเมื่อถึงเวลาแจ้งเตือนหรือมีข้อมูลเปลี่ยน
> (อย่างน้อยชั่วโมงละครั้ง) ฐานข้อมูลจึงได้พักเมื่อไม่มีคนใช้งาน

### ข้อจำกัดของแพ็กเกจฟรี

- Render หลับเมื่อไม่มีคนใช้ เปิดครั้งแรกอาจรอประมาณ 1 นาที หน้าเว็บจะขึ้นข้อความบอก
- ตอนที่ Render หลับ การเตือนก่อนถึงนัดจะไม่ทำงาน ถ้าจะเปิดบริการจริงและต้องเตือนตรงเวลา ต้องใช้ server ที่ไม่หลับ
- `GET /healthz` ใช้ตรวจว่า server ทำงาน โดยไม่ปลุกฐานข้อมูล

## ความปลอดภัยของสลิป

- สลิปเก็บบน Cloudinary แบบ `authenticated` เปิดจาก URL ตรงๆ ไม่ได้
- ดูได้ทาง `GET /api/payments/:id/slip` เฉพาะลูกค้าที่จ่าย เจ้าของร้านนั้น และแอดมิน
- ตรวจชนิดไฟล์จากเนื้อไฟล์จริง ไม่เกิน 5MB
- สลิปเก่าที่ยังเป็นสาธารณะ ย้ายด้วยคำสั่งนี้ (สำรองลง `backups/` ก่อน และย้อนกลับได้)

```bash
cd backend
npm run secure-slips                      # ดูจำนวนอย่างเดียว
npm run secure-slips -- --apply           # ย้ายจริง
npm run secure-slips -- --rollback <dir>  # ย้อนกลับ
```

## ย้ายจาก Supabase มา Neon

เดิมเว็บใช้ฐานข้อมูล Supabase ซึ่งตอนนี้เต็มแล้ว จึงย้ายมาใช้ Neon เพื่อให้เว็บรันต่อได้
(ย้ายเมื่อ 22 ธ.ค. 2026 โดยข้อมูลเดิมยังอยู่ใน Supabase)

## วิธีรันในเครื่อง

ต้องใช้ Node.js 20 ขึ้นไป

```bash
cd backend
npm install
cp .env.example .env     # แล้วใส่ค่าจริง
npm run migrate          # สร้าง/อัปเดตตาราง (รันซ้ำได้)
npm run dev              # http://localhost:5000
```

```bash
cd frontend
npm install
cp .env.example .env
npm run dev              # http://localhost:5173
```

## ฐานข้อมูล

- โครงสร้างอยู่ใน `backend/src/db/migrations/` แก้โครงสร้างด้วยการเพิ่มไฟล์ใหม่ ไม่แก้ไฟล์เดิม
- ย้ายข้อมูลจาก Supabase: `npm run import-legacy` (อ่านต้นทางอย่างเดียว และบันทึกเมื่อข้อมูลตรงกันทุกแถว)
  - เพิ่ม `-- --reset` เพื่อล้างข้อมูลใน Neon แล้วนำเข้าใหม่ **ข้อมูลที่เกิดใน Neon หลังย้ายจะหาย**
  - กู้จากไฟล์สำรอง: `npm run import-legacy -- --backup ../backups/<โฟลเดอร์>`
- `backups/` มีข้อมูลส่วนบุคคลจริง ห้าม commit หรือส่งต่อ

## บัญชีแอดมิน

ตั้งหรือเปลี่ยนรหัสผ่านด้วยคำสั่งนี้ (พิมพ์รหัสแบบไม่แสดงบนจอ) ควรเปลี่ยนก่อนใช้งานจริง

```bash
cd backend
npm run set-password -- admin@fortune.com
```

## บริการภายนอก

ปิดเป็นค่าเริ่มต้น เพื่อไม่ให้การพัฒนาส่งข้อความถึงผู้ใช้จริง

| ตัวแปร | เปิดแล้วทำอะไร |
|---|---|
| `LINE_SEND_ENABLED` | ส่งข้อความ LINE |
| `EMAIL_SEND_ENABLED` | ส่งอีเมลรีเซ็ตรหัสผ่าน |
| `ENABLE_REMINDER_JOB` | แจ้งเตือนก่อนถึงนัด (เปิดบน server ตัวเดียวเท่านั้น) |

การอัปโหลดรูปและสลิปใช้ Cloudinary จริงตามค่าใน `.env`

## ทดสอบ

```bash
cd backend
npm test                 # ใช้ฐาน fb_test และ LINE/อีเมล/Cloudinary จำลอง
```

## Deploy

push เข้า `main` แล้ว Render และ Vercel จะ deploy เอง

**Render (backend)** root `backend`, build `npm install`, start `npm start`, health check `/healthz`

| ตัวแปร | ค่า |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | connection string ของ Neon แบบ pooled |
| `JWT_SECRET` | ค่าสุ่มยาวอย่างน้อย 32 ตัว |
| `FRONTEND_URL` | `https://fortune-booking-newgit.vercel.app` |
| `CORS_ORIGINS` | โดเมนหน้าเว็บที่อนุญาต คั่นด้วย `,` |
| `LINE_CALLBACK_URL` | `https://fortune-booking-backend.onrender.com/api/auth/line/callback` (ต้องตรงกับใน LINE Developers) |
| `LINE_*`, `CLOUDINARY_*`, `BREVO_*` | กุญแจของแต่ละบริการ |
| `LINE_SEND_ENABLED`, `EMAIL_SEND_ENABLED`, `ENABLE_REMINDER_JOB` | `false` จนกว่าจะพร้อมส่งถึงลูกค้าจริง |

**Vercel (frontend)** root `frontend`, ตั้ง `VITE_API_URL` เป็น URL ของ backend (ถ้าไม่ตั้ง build จะไม่ผ่าน)
ถ้าเปลี่ยน URL ของ backend ให้แก้ `connect-src` ใน `frontend/vercel.json` ด้วย

ถ้ามี migration ใหม่ ให้รัน `npm run migrate` ก่อน deploy

## ลิงก์บริการ

- **ฐานข้อมูล Neon (ใช้อยู่):** https://console.neon.tech/app/projects/round-morning-64882727
- **ฐานข้อมูล Supabase (เก่า):** https://supabase.com/dashboard/project/ugskjtkzjtcmhomeqvsv
- **GitHub:** https://github.com/Khwanchai9999/fortune-booking-newgit
- **Line OA:** https://manager.line.biz/account/@212onkds
- **หน้าเว็บ (Vercel):** https://fortune-booking-newgit.vercel.app
- **API (Render):** https://fortune-booking-backend.onrender.com
- **รูปบน Cloudinary:** https://console.cloudinary.com/app/c-0c41e7270c98bfe7ee2203d769618b/settings/billing/plans
- **อีเมลรีเซ็ตรหัส (Brevo):** https://app.brevo.com/campaigns/listing
