const cloudinary = require('cloudinary').v2;
const multer = require('multer');

// เชื่อมต่อ Cloudinary ด้วยค่าจาก .env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// storage engine ของ multer ที่ส่งไฟล์ขึ้น Cloudinary โดยตรง
const cloudinaryStorage = (params) => ({
  _handleFile(req, file, cb) {
    const stream = cloudinary.uploader.upload_stream(params, (err, result) => {
      if (err) return cb(new Error('อัปโหลดไฟล์ไม่สำเร็จ'));
      cb(null, { path: result.secure_url, filename: result.public_id });
    });
    file.stream.pipe(stream);
  },
  _removeFile(req, file, cb) {
    cloudinary.uploader.destroy(file.filename, () => cb(null));
  },
});

// Storage สำหรับรูปร้านค้า
const shopStorage = cloudinaryStorage({
  folder: 'fortune-booking/shops',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  transformation: [{ width: 800, height: 600, crop: 'limit' }],
});

// Storage สำหรับสลิปโอนเงิน
const slipStorage = cloudinaryStorage({
  folder: 'fortune-booking/slips',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
});

const fileError = (message) => Object.assign(new Error(message), { status: 400 });

// Filter: รับเฉพาะไฟล์รูปภาพ
const imageFilter = (req, file, cb) => {
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(fileError('กรุณาอัปโหลดไฟล์รูปภาพเท่านั้น'), false);
  }
};

// Filter: รับรูปภาพและ PDF (สำหรับสลิป)
const slipFilter = (req, file, cb) => {
  if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(fileError('กรุณาอัปโหลดไฟล์รูปภาพหรือ PDF เท่านั้น'), false);
  }
};

// Multer instance สำหรับรูปร้านค้า (ใช้ใน shops.js และ admin.js)
const uploadShopImage = multer({
  storage: shopStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

// Multer instance สำหรับสลิป (ใช้ใน payments.js)
const uploadSlip = multer({
  storage: slipStorage,
  fileFilter: slipFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

module.exports = { uploadShopImage, uploadSlip };
