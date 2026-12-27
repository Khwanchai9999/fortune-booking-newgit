// preload สำหรับทดสอบ: แทนการอัปโหลดจริง (Cloudinary SDK รับเฉพาะ https จึงจำลองด้วย HTTP ไม่ได้)
const { PassThrough } = require('stream');
const cloudinary = require('cloudinary').v2;

let n = 0;
cloudinary.uploader.upload_stream = (params, done) => {
  const stream = new PassThrough();
  stream.resume();
  stream.on('end', () => {
    n += 1;
    console.log(`MOCK_UPLOAD ${params.folder} ${params.type || 'upload'}`);
    done(null, { secure_url: `https://res.example.test/file-${n}.png`, public_id: `${params.folder}/test-${n}`, format: 'png' });
  });
  return stream;
};

// ลิงก์ดาวน์โหลดแบบเซ็นชี้ไป server จำลอง
cloudinary.utils.private_download_url = (id, format, o) => `${process.env.LINE_API_BASE}/slip-file/${o.type}/${id}.${format}`;
cloudinary.uploader.destroy = (id, o, done) => { console.log(`MOCK_DESTROY ${o.type}`); done(null, { result: 'ok' }); };
