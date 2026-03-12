const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

// เชื่อมต่อ Cloudinary ด้วยค่าจาก .env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Storage สำหรับรูปร้านค้า
const shopStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'fortune-booking/shops',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: [{ width: 800, height: 600, crop: 'limit' }],
  },
});

// Storage สำหรับสลิปโอนเงิน
const slipStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'fortune-booking/slips',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
  },
});

// Filter: รับเฉพาะไฟล์รูปภาพ
const imageFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('กรุณาอัปโหลดไฟล์รูปภาพเท่านั้น'), false);
  }
};

// Filter: รับรูปภาพและ PDF (สำหรับสลิป)
const slipFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('กรุณาอัปโหลดไฟล์รูปภาพหรือ PDF เท่านั้น'), false);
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