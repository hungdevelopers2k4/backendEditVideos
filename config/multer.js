const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Tạo thư mục upload nếu chưa tồn tại
const ensureUploadDirs = () => {
  const dirs = [
    './uploads/original',
    './uploads/processed',
    './uploads/temp'
  ];
  
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
};

const sanitizeFileName = (fileName) => {
  return decodeURIComponent(fileName)
    .normalize('NFC')
    .replace(/[^\w\s.-]/gi, '_') // Thay thế ký tự đặc biệt bằng underscore
    .replace(/\s+/g, '_') // Thay thế khoảng trắng bằng underscore
    .substring(0, 100); // Giới hạn độ dài
};

// Storage configuration với xử lý lỗi
const createStorage = (destination) => {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      ensureUploadDirs();
      cb(null, destination);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const originalName = sanitizeFileName(file.originalname);
      const extension = path.extname(originalName);
      const baseName = path.basename(originalName, extension);
      
      // Tạo tên file an toàn
      const safeFileName = `video-${uniqueSuffix}-${baseName}${extension}`;
      cb(null, safeFileName);
    }
  });
};

// File filter với hỗ trợ nhiều định dạng video
const videoFileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/x-msvideo',
    'video/x-ms-wmv',
    'video/webm',
    'video/3gpp',
    'video/3gpp2',
    'video/x-matroska',
    'video/x-flv'
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}. Supported types: ${allowedMimeTypes.join(', ')}`), false);
  }
};

const audioFileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'audio/mpeg',
    'audio/wav',
    'audio/ogg',
    'audio/aac',
    'audio/flac',
    'audio/x-m4a'
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported audio type: ${file.mimetype}`), false);
  }
};

// Tạo multer instance không giới hạn kích thước file
const createUnlimitedUploader = (storage, fileFilter) => {
  return multer({
    storage,
    fileFilter,
    // Không set limits để không giới hạn
  });
};

module.exports = {
  uploadVideo: createUnlimitedUploader(createStorage('./uploads/original'), videoFileFilter),
  uploadAudio: createUnlimitedUploader(createStorage('./uploads/processed'), audioFileFilter),
  ensureUploadDirs
};