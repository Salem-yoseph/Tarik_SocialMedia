const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const {
  UPLOAD_DIR,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_SIZE_MB,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_IMAGE_EXTENSIONS,
} = require('../config');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_IMAGE_EXTENSIONS.has(ext) ? ext : '.jpg';
    const unique = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    cb(null, unique);
  },
});

function imageFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeOk = ALLOWED_IMAGE_TYPES.has((file.mimetype || '').toLowerCase());
  const extOk = ALLOWED_IMAGE_EXTENSIONS.has(ext);
  if (!mimeOk || !extOk) {
    const err = new Error('Only JPEG, PNG, WebP, and GIF image files are allowed.');
    err.status = 400;
    return cb(err, false);
  }
  return cb(null, true);
}

const uploadImage = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

function handleSingleImageUpload(fieldName) {
  return (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      return next();
    }
    return uploadImage.single(fieldName)(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            error: `Image is too large. Maximum allowed size is ${MAX_UPLOAD_SIZE_MB} MB.`,
          });
        }
        return res.status(400).json({ error: err.message });
      }
      return res.status(err.status || 400).json({ error: err.message || 'Invalid image upload.' });
    });
  };
}

function deleteLocalUpload(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (!/^\/uploads\/[a-zA-Z0-9._-]+$/.test(imageUrl)) return;
  const filename = path.basename(imageUrl);
  const resolved = path.resolve(UPLOAD_DIR, filename);
  const baseDir = path.resolve(UPLOAD_DIR);
  if (!resolved.startsWith(baseDir + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch (err) {
    console.warn('[Upload] Failed to remove old upload:', err.message);
  }
}

module.exports = {
  handleSingleImageUpload,
  deleteLocalUpload,
};
