// ===================================================
// main.jsx - จุดเริ่มต้นของ React App
// เปรียบเหมือน "สวิตช์เปิด" ที่เริ่มทุกอย่าง
// ===================================================

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css' // โหลด CSS ทั่วทั้งแอป

// เริ่มต้น React App และแนบกับ <div id="root"> ใน index.html
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
