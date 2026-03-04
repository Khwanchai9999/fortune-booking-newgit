-- ===================================================
-- ไฟล์นี้คือคำสั่ง SQL สำหรับสร้างตารางทั้งหมดในฐานข้อมูล
-- วิธีใช้: คัดลอกโค้ดทั้งหมดแล้วไปวางใน Supabase > SQL Editor > แล้วกด Run
-- ===================================================


-- ลบตารางเก่าถ้ามีอยู่แล้ว (เผื่อรัน script นี้ซ้ำ)
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS bookings CASCADE;
DROP TABLE IF EXISTS time_slots CASCADE;
DROP TABLE IF EXISTS shops CASCADE;
DROP TABLE IF EXISTS users CASCADE;


-- ===================================================
-- ตาราง users: เก็บข้อมูลผู้ใช้ทุกคน (ลูกค้า, เจ้าของร้าน, แอดมิน)
-- ===================================================
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,               -- รหัสประจำตัว (เพิ่มเองอัตโนมัติ)
  email         VARCHAR(255) UNIQUE NOT NULL,      -- อีเมล (ห้ามซ้ำ)
  password      VARCHAR(255) NOT NULL,             -- รหัสผ่านแบบ hash (ไม่เก็บ plain text)
  name          VARCHAR(255) NOT NULL,             -- ชื่อผู้ใช้
  role          VARCHAR(20) NOT NULL DEFAULT 'customer'  -- บทบาท
                CHECK (role IN ('admin', 'owner', 'customer')),  -- ต้องเป็นหนึ่งในสามนี้
  line_user_id  VARCHAR(100),                      -- LINE User ID สำหรับส่งแจ้งเตือน
  phone         VARCHAR(20),                       -- เบอร์โทรศัพท์
  created_at    TIMESTAMP DEFAULT NOW()            -- วันที่สมัคร
);


-- ===================================================
-- ตาราง shops: เก็บข้อมูลร้านดูดวงแต่ละร้าน
-- ===================================================
CREATE TABLE shops (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- เจ้าของร้าน
  name          VARCHAR(255) NOT NULL,             -- ชื่อร้าน เช่น "ร้านอาจารย์แมว"
  description   TEXT,                             -- คำอธิบายร้าน
  category      VARCHAR(100),                     -- ประเภท เช่น ไพ่ทาโรต์, โหราศาสตร์
  price         DECIMAL(10,2) DEFAULT 0,          -- ราคาต่อครั้ง
  image_url     VARCHAR(500),                     -- รูปหน้าปกร้าน
  is_active     BOOLEAN DEFAULT true,             -- ร้านเปิดอยู่ไหม
  created_at    TIMESTAMP DEFAULT NOW()
);


-- ===================================================
-- ตาราง time_slots: เก็บช่วงเวลาที่เปิดรับจอง
-- ===================================================
CREATE TABLE time_slots (
  id            SERIAL PRIMARY KEY,
  shop_id       INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  date          DATE NOT NULL,                    -- วันที่ เช่น 2024-12-25
  start_time    TIME NOT NULL,                    -- เวลาเริ่ม เช่น 10:00
  end_time      TIME NOT NULL,                    -- เวลาสิ้นสุด เช่น 10:30
  is_booked     BOOLEAN DEFAULT false,            -- ถูกจองแล้วหรือยัง (ป้องกันเวลาชนกัน)
  created_at    TIMESTAMP DEFAULT NOW(),
  -- ห้ามมีเวลาซ้ำในร้านเดียวกัน
  UNIQUE(shop_id, date, start_time)
);


-- ===================================================
-- ตาราง bookings: เก็บข้อมูลการจองทั้งหมด
-- ===================================================
CREATE TABLE bookings (
  id            SERIAL PRIMARY KEY,
  customer_id   INTEGER NOT NULL REFERENCES users(id),   -- ลูกค้าที่จอง
  shop_id       INTEGER NOT NULL REFERENCES shops(id),   -- ร้านที่จอง
  slot_id       INTEGER NOT NULL REFERENCES time_slots(id),  -- เวลาที่จอง
  note          TEXT,                             -- คำถามหรือหมายเหตุจากลูกค้า
  status        VARCHAR(20) DEFAULT 'pending'
                CHECK (status IN ('pending', 'confirmed', 'canceled', 'completed')),
  -- pending = รอยืนยัน, confirmed = ยืนยันแล้ว
  -- canceled = ยกเลิก, completed = เสร็จสิ้นแล้ว
  created_at    TIMESTAMP DEFAULT NOW()
);


-- ===================================================
-- ตาราง payments: เก็บข้อมูลการชำระเงิน
-- ===================================================
CREATE TABLE payments (
  id            SERIAL PRIMARY KEY,
  booking_id    INTEGER NOT NULL REFERENCES bookings(id),
  amount        DECIMAL(10,2) NOT NULL,           -- จำนวนเงินที่ต้องจ่าย
  slip_url      VARCHAR(500),                     -- path ของรูปสลิปที่อัปโหลด
  status        VARCHAR(20) DEFAULT 'pending'
                CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  -- pending = ยังไม่จ่าย, paid = จ่ายแล้ว
  -- failed = จ่ายไม่สำเร็จ, refunded = คืนเงินแล้ว
  paid_at       TIMESTAMP,                        -- เวลาที่จ่ายเงิน
  created_at    TIMESTAMP DEFAULT NOW()
);


-- ===================================================
-- ตาราง notifications: เก็บการแจ้งเตือนในระบบ
-- ===================================================
CREATE TABLE notifications (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id),
  message       TEXT NOT NULL,                    -- ข้อความแจ้งเตือน
  is_read       BOOLEAN DEFAULT false,            -- อ่านแล้วหรือยัง
  created_at    TIMESTAMP DEFAULT NOW()
);


-- ===================================================
-- สร้าง Admin คนแรกของระบบ
-- รหัสผ่าน: admin1234 (เข้ารหัสด้วย bcrypt แล้ว)
-- ควรเปลี่ยนรหัสผ่านทันทีหลัง deploy!
-- ===================================================
INSERT INTO users (email, password, name, role) VALUES (
  'admin@fortune.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lewdBP.vUSGV4m8e2',
  'แอดมิน',
  'admin'
);
