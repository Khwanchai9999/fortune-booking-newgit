-- ===================================================
-- 001: โครงสร้างตามฐานข้อมูลจริงบน Supabase (ตรวจจาก catalog เมื่อ 2026-12-22)
-- รันซ้ำได้: สร้างเฉพาะสิ่งที่ยังไม่มี และไม่มีคำสั่งลบข้อมูล
-- ===================================================

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password      VARCHAR(255) NOT NULL,
  name          VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'customer'
                CHECK (role IN ('admin', 'owner', 'customer')),
  line_user_id  VARCHAR(100),
  phone         VARCHAR(20),
  created_at    TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_line_user_id ON users (line_user_id);

CREATE TABLE IF NOT EXISTS shops (
  id                     SERIAL PRIMARY KEY,
  owner_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                   VARCHAR(255) NOT NULL,
  description            TEXT,
  category               VARCHAR(100)
                         CHECK (category IS NULL OR category IN ('ไพ่ทาโรต์', 'โหราศาสตร์', 'ดูลายมือ', 'ดูไพ่ยิปซี', 'ฮวงจุ้ย')),
  price                  NUMERIC(10,2) DEFAULT 0,
  image_url              VARCHAR(500),
  is_active              BOOLEAN DEFAULT true,
  created_at             TIMESTAMP DEFAULT NOW(),
  bank_name              VARCHAR(100),
  bank_account           VARCHAR(50),
  bank_account_name      VARCHAR(255),
  line_contact_url       VARCHAR(500),
  line_id                VARCHAR(100),
  contact_phone          VARCHAR(20),
  contact_note           TEXT,
  owner_reminder_minutes INTEGER DEFAULT 30,
  theme_primary          VARCHAR(20) DEFAULT '#c9a227',
  theme_bg_color         VARCHAR(20) DEFAULT '#0a0a0a',
  theme_bg_image         VARCHAR(500) DEFAULT NULL,
  banner_url             VARCHAR(500) DEFAULT NULL,
  welcome_text           TEXT
);

CREATE TABLE IF NOT EXISTS time_slots (
  id               SERIAL PRIMARY KEY,
  shop_id          INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  date             DATE NOT NULL,
  start_time       TIME NOT NULL,
  end_time         TIME NOT NULL,
  is_booked        BOOLEAN DEFAULT false,
  created_at       TIMESTAMP DEFAULT NOW(),
  reminder_minutes INTEGER DEFAULT 60,
  reminder_sent    BOOLEAN DEFAULT false,
  UNIQUE (shop_id, date, start_time)
);

CREATE TABLE IF NOT EXISTS bookings (
  id                        SERIAL PRIMARY KEY,
  customer_id               INTEGER NOT NULL REFERENCES users(id),
  shop_id                   INTEGER NOT NULL REFERENCES shops(id),
  slot_id                   INTEGER NOT NULL REFERENCES time_slots(id),
  note                      TEXT,
  status                    VARCHAR(20) DEFAULT 'pending'
                            CHECK (status IN ('pending', 'confirmed', 'canceled', 'completed')),
  created_at                TIMESTAMP DEFAULT NOW(),
  customer_reminder_minutes INTEGER DEFAULT 60,
  customer_reminder_sent    BOOLEAN DEFAULT false,
  owner_reminder_sent       BOOLEAN DEFAULT false,
  arrival_notification_sent BOOLEAN DEFAULT false
);

CREATE TABLE IF NOT EXISTS payments (
  id          SERIAL PRIMARY KEY,
  booking_id  INTEGER NOT NULL REFERENCES bookings(id),
  amount      NUMERIC(10,2) NOT NULL,
  slip_url    VARCHAR(500),
  status      VARCHAR(20) DEFAULT 'pending'
              CHECK (status IN ('pending', 'reviewing', 'paid', 'failed', 'refunded')),
  paid_at     TIMESTAMP,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  message     TEXT NOT NULL,
  is_read     BOOLEAN DEFAULT false,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token       VARCHAR(64) NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used        BOOLEAN DEFAULT false,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
