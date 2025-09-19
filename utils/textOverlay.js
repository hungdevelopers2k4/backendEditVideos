const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

class TextOverlay {
  static addTextToVideo(inputPath, outputPath, textSettings) {
    return new Promise((resolve, reject) => {
      const { content, position, fontSize, color, hasBackground } = textSettings;
      
      // Calculate position
      let x = '10';
      let y = '10';
      
      switch (position) {
        case 'top-left': x = '10'; y = '10'; break;
        case 'top-center': x = '(w-text_w)/2'; y = '10'; break;
        case 'top-right': x = 'w-text_w-10'; y = '10'; break;
        case 'center': x = '(w-text_w)/2'; y = '(h-text_h)/2'; break;
        case 'bottom-left': x = '10'; y = 'h-text_h-10'; break;
        case 'bottom-center': x = '(w-text_w)/2'; y = 'h-text_h-10'; break;
        case 'bottom-right': x = 'w-text_w-10'; y = 'h-text_h-10'; break;
      }

      // Check if font file exists
      const fontFile = path.join(__dirname, '..', 'assets', 'fonts', 'Arial.ttf');
      const fontConfig = fs.existsSync(fontFile) ? `:fontfile=${fontFile}` : '';

      // Tạo box nền nếu cần
      const boxConfig = hasBackground ? 
        `:box=1:boxcolor=black@0.5:boxborderw=5` : '';

      ffmpeg(inputPath)
        .videoFilter(`drawtext=text='${content}'${fontConfig}:fontsize=${fontSize}:fontcolor=${color}:x=${x}:y=${y}${boxConfig}`)
        .output(outputPath)
        .on('end', () => {
          // Thay thế file gốc bằng file đã xử lý
          fs.unlinkSync(inputPath);
          fs.renameSync(outputPath, inputPath);
          resolve(inputPath);
        })
        .on('error', reject)
        .run();
    });
  }

  static validateTextSettings(settings) {
    const { content, position, fontSize, color } = settings;
    
    if (!content || content.trim().length === 0) {
      throw new Error('Text content is required');
    }

    const validPositions = ['top-left', 'top-center', 'top-right', 'center', 'bottom-left', 'bottom-center', 'bottom-right'];
    if (position && !validPositions.includes(position)) {
      throw new Error('Invalid text position');
    }

    if (fontSize && (isNaN(fontSize) || fontSize < 10 || fontSize > 100)) {
      throw new Error('Font size must be between 10 and 100');
    }

    // Simple color validation (could be enhanced with regex)
    if (color && typeof color !== 'string') {
      throw new Error('Color must be a string');
    }

    return true;
  }

  static async addSubtitlesFromSRT(videoPath, srtPath, outputPath) {
    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .input(srtPath)
        .outputOptions('-c copy')
        .outputOptions('-c:s mov_text')
        .outputOptions('-metadata:s:s:0 language=eng')
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }
}

module.exports = TextOverlay;