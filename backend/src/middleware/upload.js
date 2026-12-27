const cloudinary = require('cloudinary').v2;
const multer = require('multer');

// เชื่อมต่อ Cloudinary ด้วยค่าจาก .env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const fileError = (message) => Object.assign(new Error(message), { status: 400 });

// ดูชนิดไฟล์จากไบต์แรกของไฟล์จริง เพราะ mimetype ที่เบราว์เซอร์ส่งมาปลอมได้
function sniffType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

// storage engine ของ multer: ตรวจไฟล์ให้ผ่านก่อน แล้วจึงส่งขึ้น Cloudinary
const cloudinaryStorage = (params, allowedTypes) => ({
  _handleFile(req, file, cb) {
    const chunks = [];
    file.stream.on('data', (chunk) => chunks.push(chunk));
    file.stream.on('error', cb);
    file.stream.on('end', () => {
      if (file.stream.truncated) return cb(null, {}); // เกินขนาด multer จะตอบ error เอง ไม่ต้องอัปโหลด
      const buffer = Buffer.concat(chunks);
      if (!allowedTypes.includes(sniffType(buffer))) return cb(fileError('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
      cloudinary.uploader.upload_stream(params, (err, result) => {
        if (err) return cb(new Error('อัปโหลดไฟล์ไม่สำเร็จ'));
        cb(null, { path: result.secure_url, filename: result.public_id, format: result.format });
      }).end(buffer);
    });
  },
  _removeFile(req, file, cb) {
    if (!file.filename) return cb(null);
    cloudinary.uploader.destroy(file.filename, { type: params.type || 'upload' }, () => cb(null));
  },
});

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SLIP_TYPES = [...IMAGE_TYPES, 'application/pdf'];

const makeUpload = (params, types, message) => multer({
  storage: cloudinaryStorage(params, types),
  fileFilter: (req, file, cb) => (types.includes(file.mimetype) ? cb(null, true) : cb(fileError(message), false)),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

// รูปร้านค้า เป็นรูปสาธารณะ (ใช้ใน shops.js และ admin.js)
const uploadShopImage = makeUpload({
  folder: 'fortune-booking/shops',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  transformation: [{ width: 800, height: 600, crop: 'limit' }],
}, IMAGE_TYPES, 'กรุณาอัปโหลดไฟล์รูปภาพเท่านั้น');

// สลิป เก็บแบบ authenticated: เปิดจาก URL ตรงๆ ไม่ได้ ต้องดูผ่าน API ที่ตรวจสิทธิ์ (services/slips.js)
const uploadSlip = makeUpload({
  type: 'authenticated',
  folder: 'fortune-booking/slips',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
}, SLIP_TYPES, 'กรุณาอัปโหลดไฟล์รูปภาพหรือ PDF เท่านั้น');

module.exports = { uploadShopImage, uploadSlip };
