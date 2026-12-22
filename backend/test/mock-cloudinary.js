// preload สำหรับทดสอบ: แทนการอัปโหลดจริง (Cloudinary SDK รับเฉพาะ https จึงจำลองด้วย HTTP ไม่ได้)
const { PassThrough } = require('stream');
const cloudinary = require('cloudinary').v2;

let n = 0;
cloudinary.uploader.upload_stream = (params, done) => {
  const stream = new PassThrough();
  stream.resume();
  stream.on('end', () => {
    n += 1;
    console.log(`MOCK_UPLOAD ${params.folder}`);
    done(null, { secure_url: `https://res.example.test/file-${n}.png`, public_id: `test-${n}` });
  });
  return stream;
};
