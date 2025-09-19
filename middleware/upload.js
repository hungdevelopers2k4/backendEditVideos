const multer = require('multer');
const path = require('path');
const fs = require('fs');

const ensureUploadDirs = () => {
  const uploadDirs = ['./uploads/original', './uploads/processed', './uploads/temp'];
  uploadDirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
};

// Configure storage for original videos
const originalStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDirs();
    cb(null, './uploads/original');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// Configure storage for processed videos
const processedStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDirs();
    cb(null, './uploads/processed');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter for videos
const videoFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('video/')) {
    cb(null, true);
  } else {
    cb(new Error('Only video files are allowed!'), false);
  }
};

// File filter for audio
const audioFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('audio/')) {
    cb(null, true);
  } else {
    cb(new Error('Only audio files are allowed!'), false);
  }
};

// Tạo multer instances
const uploadVideo = multer({ 
  storage: originalStorage, 
  fileFilter: videoFilter
});

const uploadAudio = multer({ 
  storage: processedStorage, 
  fileFilter: audioFilter
});

// Middleware kiểm tra dung lượng đĩa
const checkDiskSpace = (req, res, next) => {
  try {
    const estimatedSize = parseInt(req.headers['content-length'] || '0', 10);

    // Nếu không có content-length (trình duyệt có thể không gửi), vẫn cho qua
    if (!Number.isFinite(estimatedSize) || estimatedSize <= 0) {
      return next();
    }

    // Dùng DiskSpaceManager để kiểm tra
    const DiskSpaceManager = require('../utils/diskSpaceManager');
    const manager = new DiskSpaceManager('./uploads');
    const freeSpace = manager.getFreeDiskSpace();

    if (freeSpace > 0 && freeSpace < estimatedSize * 2) {
      return res.status(507).json({
        error: 'Insufficient disk space',
        message: 'Server does not have enough free space to store this video.'
      });
    }
  } catch (error) {
    console.error('Error checking disk space:', error);
    // Không chặn upload nếu không kiểm tra được; tiếp tục xử lý
  }

  next();
};

// Export các middleware
module.exports = {
  uploadVideo: uploadVideo.single('video'),
  uploadAudio: uploadAudio.single('music'),
  checkDiskSpace
};