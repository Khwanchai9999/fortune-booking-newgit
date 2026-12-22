# 🔮 Fortune Booking - เว็บจองคิวดูดวง

React + Vite (frontend) · Express (backend) · PostgreSQL บน Neon · LINE · Cloudinary · Brevo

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
- ย้ายข้อมูลจากฐาน Supabase เดิม: `npm run import-legacy` (อ่านต้นทางอย่างเดียว และ COMMIT เมื่อข้อมูลตรงกันทุกแถว)
  - เพิ่ม `-- --reset` เพื่อล้างข้อมูลใน Neon แล้วนำเข้าใหม่ **ข้อมูลที่เกิดใน Neon หลังย้ายจะหาย**
  - กู้จากไฟล์สำรอง: `npm run import-legacy -- --backup ../backups/<โฟลเดอร์>`
- `backups/` มีข้อมูลส่วนบุคคลจริง ห้าม commit หรือส่งต่อ

## บัญชีแอดมิน

ไม่มีรหัสผ่านเริ่มต้น ตั้งรหัสด้วยคำสั่งนี้ (พิมพ์รหัสแบบไม่แสดงบนจอ):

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

1. Backend (Render) ตั้ง `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `LINE_CALLBACK_URL` และกุญแจบริการต่างๆ
2. รัน `npm run migrate`
3. เปิด `LINE_SEND_ENABLED`, `EMAIL_SEND_ENABLED`, `ENABLE_REMINDER_JOB`
4. Frontend (Vercel) ตั้ง `VITE_API_URL` และตั้งให้ทุก path ชี้ไป `index.html`
5. LINE Developers: ตั้ง Callback URL ให้ตรงกับ `LINE_CALLBACK_URL`

ต้อง deploy backend และ frontend พร้อมกัน เพราะขั้นตอน LINE Login เปลี่ยนแล้ว

## ลิงก์บริการ

**ฐานข้อมูล Supabase**

https://supabase.com/dashboard/project/ugskjtkzjtcmhomeqvsv



**GitHub**

https://github.com/Khwanchai9999/fortune-booking-newgit\\



**Line OA**

https://manager.line.biz/account/@212onkds



**web deploy render**

https://dashboard.render.com/static/srv-d6kjmpua2pns7390mdvg



**web URL photo cloudinary**

https://console.cloudinary.com/app/c-0c41e7270c98bfe7ee2203d769618b/settings/billing/plans



**เว็บบอทยิงเว็บ**

https://dashboard.uptimerobot.com/monitors



**เว็บสำหรับส่งอีเมลล์ รีเซตรหัส brevo**

https://app.brevo.com/campaigns/listing



