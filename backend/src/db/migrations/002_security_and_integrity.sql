-- ===================================================
-- 002: ความปลอดภัยและความถูกต้องของข้อมูล (รันซ้ำได้)
-- ===================================================

-- ลบแบบเก็บประวัติ + ใช้ยกเลิก token เดิมของผู้ใช้
ALTER TABLE users      ADD COLUMN IF NOT EXISTS deleted_at    TIMESTAMPTZ;
ALTER TABLE users      ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops      ADD COLUMN IF NOT EXISTS deleted_at    TIMESTAMPTZ;
ALTER TABLE time_slots ADD COLUMN IF NOT EXISTS deleted_at    TIMESTAMPTZ;

-- ค่าเวลาเดิมเป็น UTC แต่ไม่มี timezone กำกับ ทำให้หน้าเว็บแสดงเพี้ยน 7 ชั่วโมง
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND data_type = 'timestamp without time zone'
      AND table_name IN ('users', 'shops', 'time_slots', 'bookings', 'payments', 'notifications')
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE timestamptz USING %I AT TIME ZONE ''UTC''',
                   r.table_name, r.column_name, r.column_name);
  END LOOP;
END $$;

-- สถานะชั่วคราวของ LINE OAuth (เก็บเฉพาะ hash และใช้ได้ครั้งเดียว)
CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash  CHAR(64) PRIMARY KEY,
  mode        VARCHAR(10) NOT NULL CHECK (mode IN ('login', 'link')),
  user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
  challenge   CHAR(64),
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_handoffs (
  code_hash    CHAR(64) PRIMARY KEY,
  mode         VARCHAR(10) NOT NULL CHECK (mode IN ('login', 'link')),
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  line_user_id VARCHAR(100),
  challenge    CHAR(64),
  expires_at   TIMESTAMPTZ NOT NULL
);

-- หนึ่งช่วงเวลามีการจองที่ยังไม่ยกเลิกได้รายการเดียว
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_slot ON bookings (slot_id) WHERE status <> 'canceled';
CREATE UNIQUE INDEX IF NOT EXISTS payments_booking_id_key ON payments (booking_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_line_user_id_active_key ON users (line_user_id)
  WHERE line_user_id IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON bookings (customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_shop_id     ON bookings (shop_id);
CREATE INDEX IF NOT EXISTS idx_shops_owner_id       ON shops (owner_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user   ON notifications (user_id, created_at DESC);

-- ป้องกันช่วงเวลาทับกัน (ตรวจเฉพาะแถวที่เพิ่มหรือแก้เวลา ข้อมูลเก่าจึงไม่ถูกปฏิเสธ)
-- ถ้าเวลาจบน้อยกว่าเวลาเริ่ม ถือว่าข้ามเที่ยงคืน
CREATE OR REPLACE FUNCTION check_time_slot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  new_start TIMESTAMP := NEW.date + NEW.start_time;
  new_end   TIMESTAMP := NEW.date + NEW.end_time;
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
  IF NEW.end_time <= NEW.start_time THEN new_end := new_end + INTERVAL '1 day'; END IF;

  IF NEW.end_time = NEW.start_time OR new_end - new_start > INTERVAL '12 hours' THEN
    RAISE EXCEPTION 'slot_invalid_duration' USING ERRCODE = '23514';
  END IF;

  -- ล็อกระดับร้าน กันสองคำขอเพิ่มเวลาทับกันพร้อมกัน
  PERFORM pg_advisory_xact_lock(7421, NEW.shop_id);

  IF EXISTS (
    SELECT 1 FROM time_slots t
    WHERE t.shop_id = NEW.shop_id AND t.id <> NEW.id AND t.deleted_at IS NULL
      AND t.date BETWEEN NEW.date - 1 AND NEW.date + 1
      AND NOT (t.date = NEW.date AND t.start_time = NEW.start_time)  -- ซ้ำเป๊ะให้ UNIQUE จัดการ
      AND t.date + t.start_time < new_end
      AND t.date + t.end_time + CASE WHEN t.end_time <= t.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END > new_start
  ) THEN
    RAISE EXCEPTION 'slot_overlap' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS time_slots_check ON time_slots;
CREATE TRIGGER time_slots_check
  BEFORE INSERT OR UPDATE OF shop_id, date, start_time, end_time, deleted_at ON time_slots
  FOR EACH ROW EXECUTE FUNCTION check_time_slot();
