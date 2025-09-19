const fs = require('fs');
const path = require('path');

class DiskSpaceManager {
  constructor(uploadPath = './uploads') {
    this.uploadPath = uploadPath;
  }

  // Kiểm tra dung lượng đĩa còn trống
  getFreeDiskSpace() {
    try {
      const stats = fs.statfsSync(this.uploadPath);
      return stats.bsize * stats.bfree; // bytes free
    } catch (error) {
      console.error('Error checking disk space:', error);
      return 0;
    }
  }

  // Định dạng bytes sang GB/MB
  formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
    
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  // Kiểm tra xem có đủ dung lượng cho file mới không
  hasEnoughSpace(fileSize) {
    const freeSpace = this.getFreeDiskSpace();
    return freeSpace > fileSize * 2; // Yêu cầu không gian gấp đôi file size để an toàn
  }

  // Dọn dẹp file tạm cũ
  cleanupOldFiles(maxAgeHours = 24) {
    const now = Date.now();
    const maxAgeMs = maxAgeHours * 60 * 60 * 1000;
    
    const cleanupDirectory = (dirPath) => {
      try {
        const files = fs.readdirSync(dirPath);
        
        files.forEach(file => {
          const filePath = path.join(dirPath, file);
          const stat = fs.statSync(filePath);
          
          if (now - stat.mtimeMs > maxAgeMs) {
            fs.unlinkSync(filePath);
            console.log(`Deleted old file: ${filePath}`);
          }
        });
      } catch (error) {
        console.error(`Error cleaning up directory ${dirPath}:`, error);
      }
    };
    
    // Dọn dẹp các thư mục upload
    ['original', 'processed', 'temp'].forEach(dir => {
      cleanupDirectory(path.join(this.uploadPath, dir));
    });
  }
}

module.exports = DiskSpaceManager;