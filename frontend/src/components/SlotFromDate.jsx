// ===================================================
// components/SlotFromDate.jsx — เลือกวันเริ่มดูคิว (API ส่งคิวว่างครั้งละ 31 วัน)
// ===================================================

import { todayBangkok } from '../utils/date';

export default function SlotFromDate({ value, onChange }) {
  return (
    <div className="form-group">
      <label className="form-label">ดูคิวตั้งแต่วันที่ (แสดงครั้งละ 31 วัน)</label>
      <input type="date" className="form-input" aria-label="ดูคิวตั้งแต่วันที่"
        min={todayBangkok()} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
