const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

class AudioMixer {
  static async getAudioDuration(audioPath) {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(audioPath, (err, metadata) => {
        if (err) reject(err);
        else resolve(metadata.format.duration);
      });
    });
  }

  static async mixAudioWithVideo(videoPath, audioPath, volume = 0.3) {
    try {
      const videoDuration = await this.getAudioDuration(videoPath);
      const audioDuration = await this.getAudioDuration(audioPath);

      // Tạo đường dẫn output tạm thời
      const outputDir = path.dirname(videoPath);
      const outputFileName = `mixed_${path.basename(videoPath)}`;
      const outputPath = path.join(outputDir, outputFileName);

      // Calculate how many times we need to loop the audio
      const loops = Math.ceil(videoDuration / audioDuration);

      return new Promise((resolve, reject) => {
        // Create a complex filter to loop audio and mix with video audio
        const filterComplex = [
          `[1:a]aloop=loop=${loops}:size=2e+09,volume=${volume}[a]`,
          `[0:a][a]amix=inputs=2:duration=first,volume=1.5[audio]`
        ];

        ffmpeg()
          .input(videoPath)
          .input(audioPath)
          .complexFilter(filterComplex)
          .map('0:v')
          .map('[audio]')
          .outputOptions('-shortest')
          .output(outputPath)
          .on('end', () => {
            // Thay thế file video cũ bằng file đã xử lý
            fs.unlinkSync(videoPath);
            fs.renameSync(outputPath, videoPath);
            resolve(videoPath);
          })
          .on('error', reject)
          .run();
      });
    } catch (error) {
      console.error('Error mixing audio:', error);
      throw error;
    }
  }

  static async replaceAudio(videoPath, audioPath, volume = 1.0) {
    try {
      // Tạo đường dẫn output tạm thời
      const outputDir = path.dirname(videoPath);
      const outputFileName = `replaced_${path.basename(videoPath)}`;
      const outputPath = path.join(outputDir, outputFileName);

      const videoDuration = await this.getAudioDuration(videoPath);
      const audioDuration = await this.getAudioDuration(audioPath);

      // Calculate how many times we need to loop the audio
      const loops = Math.ceil(videoDuration / audioDuration);

      return new Promise((resolve, reject) => {
        const filterComplex = [
          `[1:a]aloop=loop=${loops}:size=2e+09,volume=${volume}[a]`
        ];

        ffmpeg()
          .input(videoPath)
          .input(audioPath)
          .complexFilter(filterComplex)
          .map('0:v')
          .map('[a]')
          .outputOptions('-shortest')
          .output(outputPath)
          .on('end', () => {
            // Thay thế file video cũ bằng file đã xử lý
            fs.unlinkSync(videoPath);
            fs.renameSync(outputPath, videoPath);
            resolve(videoPath);
          })
          .on('error', reject)
          .run();
      });
    } catch (error) {
      console.error('Error replacing audio:', error);
      throw error;
    }
  }

  static async adjustAudioVolume(inputPath, outputPath, volume) {
    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .audioFilters(`volume=${volume}`)
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }

  static async fadeAudio(inputPath, outputPath, fadeInDuration = 2, fadeOutDuration = 2) {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(inputPath, (err, metadata) => {
        if (err) return reject(err);

        const duration = metadata.format.duration;
        const fadeOutStart = duration - fadeOutDuration;

        ffmpeg(inputPath)
          .audioFilters(`afade=t=in:st=0:d=${fadeInDuration},afade=t=out:st=${fadeOutStart}:d=${fadeOutDuration}`)
          .output(outputPath)
          .on('end', resolve)
          .on('error', reject)
          .run();
      });
    });
  }

  static async extractAudio(videoPath, outputPath) {
    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .output(outputPath)
        .noVideo()
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
  }
}

module.exports = AudioMixer;