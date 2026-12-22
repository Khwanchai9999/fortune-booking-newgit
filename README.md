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
| Render | API (Express) | รันเป็น server ต่อเนื่อง จึงตั้งงานแจ้งเตือนที่เช็กเวลาทุกนาทีได้ |
| UptimeRobot | บอทยิงเว็บเป็นระยะ | Render แบบฟรีจะหลับเมื่อไม่มีคนเรียก 15 นาที ถ้าหลับ การแจ้งเตือนจะไม่ทำงาน |
| Neon | ฐานข้อมูล PostgreSQL | ใช้แทน Supabase ที่เต็ม และมีแพ็กเกจฟรี |
| Cloudinary | รูปร้านและสลิป | ไฟล์บนเครื่อง Render แบบฟรีหายเมื่อรีสตาร์ต |
| LINE | ล็อกอินและแจ้งเตือน | ลูกค้าใช้อยู่แล้ว ไม่ต้องลงแอปเพิ่ม |
| Brevo | อีเมลรีเซ็ตรหัสผ่าน | ส่งอีเมลผ่าน API ได้ |

> **ประหยัดโควตา Neon:** งานแจ้งเตือนอ่านฐานข้อมูลเมื่อถึงเวลาแจ้งเตือนหรือมีข้อมูลเปลี่ยน
> (อย่างน้อยชั่วโมงละครั้ง) ฐานข้อมูลจึงได้พักเมื่อไม่มีคนใช้งาน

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

1. Backend (Render) ตั้ง `NODE_ENV=production`, `DATABASE_URL` (ของ Neon), `JWT_SECRET`, `FRONTEND_URL`, `LINE_CALLBACK_URL` และกุญแจบริการต่างๆ
2. รัน `npm run migrate`
3. เปิด `LINE_SEND_ENABLED`, `EMAIL_SEND_ENABLED`, `ENABLE_REMINDER_JOB`
4. Frontend (Vercel) ตั้ง `VITE_API_URL` และตั้งให้ทุก path ชี้ไป `index.html`
5. LINE Developers: ตั้ง Callback URL ให้ตรงกับ `LINE_CALLBACK_URL`

ต้อง deploy backend และ frontend พร้อมกัน เพราะขั้นตอน LINE Login เปลี่ยนแล้ว

## ลิงก์บริการ

- **ฐานข้อมูล Neon (ใช้อยู่):** https://console.neon.tech/app/projects/round-morning-64882727
- **ฐานข้อมูล Supabase (เก่า):** https://supabase.com/dashboard/project/ugskjtkzjtcmhomeqvsv
- **GitHub:** https://github.com/Khwanchai9999/fortune-booking-newgit
- **Line OA:** https://manager.line.biz/account/@212onkds
- **Web deploy Render:** https://dashboard.render.com/static/srv-d6kjmpua2pns7390mdvg
- **รูปบน Cloudinary:** https://console.cloudinary.com/app/c-0c41e7270c98bfe7ee2203d769618b/settings/billing/plans
- **บอทยิงเว็บ:** https://dashboard.uptimerobot.com/monitors
- **อีเมลรีเซ็ตรหัส (Brevo):** https://app.brevo.com/campaigns/listing
