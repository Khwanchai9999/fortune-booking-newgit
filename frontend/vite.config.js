import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  // กันเว็บจริงเรียก localhost: build บน Vercel/Render ต้องมี VITE_API_URL ที่เป็น https
  const url = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || ''
  if (command === 'build' && (process.env.VERCEL || process.env.RENDER) && !url.startsWith('https://')) {
    throw new Error('ต้องตั้ง VITE_API_URL เป็น https URL ของ backend ก่อน build')
  }
  return { plugins: [react()] }
})
