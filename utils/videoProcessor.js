const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const AudioMixer = require('./audioMixer');
const TextOverlay = require('./textOverlay');

class VideoProcessor {
  constructor(inputPath, outputDir) {
    this.inputPath = inputPath;
    this.outputDir = outputDir;
  }

  // Get video duration
  async getDuration() {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(this.inputPath, (err, metadata) => {
        if (err) {
          console.error('FFmpeg ffprobe error:', err);
          reject(new Error(`Failed to probe video: ${err.message}`));
        } else if (!metadata.format?.duration) {
          reject(new Error('Could not determine video duration'));
        } else {
          resolve(metadata.format.duration);
        }
      });
    });
  }

  // Split video into random clips
  async splitRandomClips(minDuration = 60, maxDuration = 120) {
    try {
      const totalDuration = await this.getDuration();
      if (totalDuration < minDuration) {
        throw new Error('Video duration is too short to split');
      }

      const clips = [];
      let currentPosition = 0;

      while (currentPosition < totalDuration) {
        const clipDuration = Math.random() * (maxDuration - minDuration) + minDuration;
        const clipEnd = Math.min(currentPosition + clipDuration, totalDuration);
        const actualDuration = clipEnd - currentPosition;

        if (actualDuration < minDuration / 2) break;

        const outputPath = path.join(this.outputDir, `clip_${Date.now()}_${clips.length}.mp4`);

        try {
          await new Promise((resolve, reject) => {
            ffmpeg(this.inputPath)
              .setStartTime(currentPosition)
              .setDuration(actualDuration)
              .output(outputPath)
              .on('start', (commandLine) => {
                console.log('FFmpeg command:', commandLine);
              })
              .on('end', () => {
                console.log(`Clip created: ${outputPath}`);
                clips.push({
                  path: outputPath,
                  duration: actualDuration,
                  start: currentPosition,
                  end: clipEnd,
                  _id: new mongoose.Types.ObjectId()
                });
                resolve();
              })
              .on('error', (err) => {
                console.error('FFmpeg split error:', err);
                reject(new Error(`Failed to create clip: ${err.message}`));
              })
              .run();
          });
        } catch (err) {
          console.error('Error creating clip:', err);
          throw err;
        }

        currentPosition = clipEnd;
      }

      if (clips.length === 0) {
        throw new Error('No clips were created');
      }

      return clips;
    } catch (error) {
      console.error('Split random clips error:', error);
      throw error;
    }
  }

  // Change resolution
  changeResolution(inputPath, outputPath, resolution) {
    let size;
    switch (resolution) {
      case '720p': size = '1280x720'; break;
      case '1080p': size = '1920x1080'; break;
      case '2K': size = '2560x1440'; break;
      case '4K': size = '3840x2160'; break;
      default: size = '1920x1080';
    }

    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .size(size)
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }

  // Change aspect ratio
  changeAspectRatio(inputPath, outputPath, aspectRatio) {
    let filter;
    switch (aspectRatio) {
      case '9:16': filter = 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2'; break;
      case '16:9': filter = 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2'; break;
      case '1:1': filter = 'scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2'; break;
      case '4:5': filter = 'scale=864:1080:force_original_aspect_ratio=decrease,pad=864:1080:(ow-iw)/2:(oh-ih)/2'; break;
      default: filter = 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2';
    }

    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .videoFilter(filter)
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }

  // Process a single clip với xử lý nhạc nền và phụ đề
  async processClip(settings, clipPath) {
    const { outputResolution, aspectRatio, backgroundMusic, textOverlay, replaceOriginalAudio, musicVolume } = settings;
    let currentPath = clipPath;
    
    // Lấy thông tin duration của clip
    const clipDuration = await new Promise((resolve, reject) => {
      ffmpeg.ffprobe(clipPath, (err, metadata) => {
        if (err) reject(err);
        else resolve(metadata.format.duration);
      });
    });

    // Xử lý nhạc nền nếu có
    if (backgroundMusic && backgroundMusic.path) {
      try {
        if (replaceOriginalAudio) {
          // Thay thế âm thanh gốc bằng nhạc nền
          await AudioMixer.replaceAudio(currentPath, backgroundMusic.path, musicVolume || 0.7);
        } else {
          // Trộn nhạc nền với âm thanh gốc
          await AudioMixer.mixAudioWithVideo(currentPath, backgroundMusic.path, musicVolume || 0.3);
        }
        console.log('Background music processed successfully');
      } catch (error) {
        console.error('Error processing background music:', error);
        throw error;
      }
    }

    // Xử lý phụ đề nếu có
    if (textOverlay && textOverlay.content) {
      try {
        const tempOutputPath = path.join(path.dirname(currentPath), `temp_${path.basename(currentPath)}`);
        await TextOverlay.addTextToVideo(currentPath, tempOutputPath, textOverlay);
        console.log('Text overlay processed successfully');
      } catch (error) {
        console.error('Error processing text overlay:', error);
        throw error;
      }
    }

    // Change resolution if needed
    if (outputResolution && outputResolution !== 'original') {
      const resOutputPath = path.join(this.outputDir, `res_${path.basename(currentPath)}`);
      await this.changeResolution(currentPath, resOutputPath, outputResolution);
      
      // Xóa file cũ nếu không phải là file gốc
      if (currentPath !== clipPath) {
        fs.unlinkSync(currentPath);
      }
      
      currentPath = resOutputPath;
    }

    // Change aspect ratio if needed
    if (aspectRatio && aspectRatio !== 'original') {
      const aspectOutputPath = path.join(this.outputDir, `aspect_${path.basename(currentPath)}`);
      await this.changeAspectRatio(currentPath, aspectOutputPath, aspectRatio);
      
      // Xóa file cũ
      if (currentPath !== clipPath) {
        fs.unlinkSync(currentPath);
      }
      
      currentPath = aspectOutputPath;
    }

    return {
      path: currentPath,
      duration: clipDuration,
      resolution: outputResolution,
      aspectRatio: aspectRatio
    };
  }

  // Process video with all options
  async processVideo(settings) {
    const { outputResolution, aspectRatio, backgroundMusic, textOverlay } = settings;

    // Assume clips are already split and stored in video.clips
    const video = await Video.findOne({ originalPath: this.inputPath });
    if (!video || !video.clips || video.clips.length === 0) {
      throw new Error('No clips available for processing');
    }

    const processedClips = [];

    for (const clip of video.clips) {
      const processedClip = await this.processClip(settings, clip.clipPath);
      processedClips.push(processedClip);
    }

    return processedClips;
  }

  // Extract audio from video for speech recognition
  async extractAudioForSubtitles(videoPath, outputPath) {
    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .output(outputPath)
        .noVideo()
        .audioCodec('pcm_s16le')
        .audioFrequency(16000)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }
}

module.exports = VideoProcessor;