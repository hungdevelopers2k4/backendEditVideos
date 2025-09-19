const Video = require('../models/Video');
const VideoProcessor = require('../utils/videoProcessor');
const path = require('path');
const fs = require('fs');


exports.uploadVideo = async (req, res, next) => {
  let video;
  try {
    console.log('Upload request received:', {
      file: req.file ? {
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: req.file.path
      } : 'No file',
      body: req.body
    });

    if (!req.file) {
      console.error('No file uploaded in request');
      return res.status(400).json({ error: 'No video file uploaded' });
    }

    const validMimeTypes = [
      'video/mp4',
      'video/quicktime', // .mov
      'video/mpeg',
      'video/x-msvideo', // .avi
      'video/x-matroska', // .mkv
      'video/webm',
      'video/x-ms-wmv', // .wmv
      'video/x-flv'
    ];
    if (!validMimeTypes.includes(req.file.mimetype)) {
      console.error(`Invalid file type: ${req.file.mimetype}`);
      return res.status(400).json({ error: `Unsupported video format: ${req.file.mimetype}` });
    }

    let processingSettings = {};
    try {
      if (req.body.settings) {
        processingSettings = JSON.parse(req.body.settings);
      }
    } catch (parseError) {
      console.error('Failed to parse settings:', parseError.message);
      return res.status(400).json({ error: 'Invalid processing settings' });
    }

    const originalName = decodeURIComponent(req.file.originalname)
      .normalize('NFC') 
      .replace(/[^\w\s.-]/gi, '_')
      .substring(0, 255);

    video = new Video({
      userId: req.user.id,
      originalName: originalName, 
      originalPath: req.file.path,
      processingSettings: processingSettings,
      status: 'uploading'
    });

    try {
      await video.save();
      console.log(`Video metadata saved: ${video._id}`);
    } catch (dbError) {
      console.error('Database save error:', dbError.message);
      return res.status(500).json({ error: 'Failed to save video metadata to database' });
    }

    // Step 5: Ensure output directory exists
    const outputDir = path.join(__dirname, '..', 'uploads', 'processed');
    try {
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
        console.log(`Created output directory: ${outputDir}`);
      }
    } catch (fsError) {
      console.error('Failed to create output directory:', fsError.message);
      await Video.findByIdAndUpdate(video._id, { status: 'failed' });
      return res.status(500).json({ error: 'Failed to set up output directory' });
    }

    // Step 6: Initialize video processor
    const processor = new VideoProcessor(video.originalPath, outputDir);

    // Step 7: Validate input file with FFmpeg
    try {
      const duration = await processor.getDuration();
      console.log(`Video duration: ${duration} seconds`);
    } catch (probeError) {
      console.error('FFmpeg probe error:', probeError.message);
      await Video.findByIdAndUpdate(video._id, { status: 'failed' });
      return res.status(400).json({ error: 'Invalid or corrupted video file' });
    }

    // Step 8: Split video into clips
    let clips;
    
    try {
      clips = await processor.splitRandomClips(60, 120); // 1-2 minutes
      console.log(`Video split into ${clips.length} clips`);
    } catch (splitError) {
      console.error('Video splitting error:', splitError.message);
      await Video.findByIdAndUpdate(video._id, { status: 'failed' });
      return res.status(500).json({ error: 'Failed to split video into clips' });
    }

    // Step 9: Save clips info to database
    video.clips = clips.map((clip, index) => ({
      _id: clip._id || require('mongoose').Types.ObjectId(),
      clipName: `Clip ${index + 1}`,
      clipPath: clip.path,
      duration: clip.duration,
      start: clip.start,
      end: clip.end,
      status: 'raw'
    }));

    video.status = 'split';
    try {
      await video.save();
      console.log(`Updated video with clips: ${video._id}`);
    } catch (dbError) {
      console.error('Database update error:', dbError.message);
      return res.status(500).json({ error: 'Failed to update video metadata with clips' });
    }

    // Step 10: Send success response
    res.status(201).json({
      message: 'Video uploaded and split successfully',
      videoId: video._id,
      file: {
        name: req.file.originalname,
        size: req.file.size,
        type: req.file.mimetype
      },
      clips: video.clips
    });
     console.log('Generated clips:', clips.map(clip => ({
      path: clip.path,
      duration: clip.duration,
      start: clip.start,
      end: clip.end,
      exists: fs.existsSync(clip.path)
    })));
  } catch (error) {
    console.error('Upload video error:', {
      message: error.message,
      stack: error.stack
    });
    if (video?._id) {
      await Video.findByIdAndUpdate(video._id, { status: 'failed' });
    }
    res.status(500).json({ error: 'Internal server error during video upload' });
    next(error);
  }
};
// Process a specific clip
exports.processClip = async (req, res, next) => {
  try {
    const { videoId, clipId } = req.params;
    const settings = req.body;

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({ error: 'Video not found' });
    }

    const clip = video.clips.id(clipId);
    if (!clip) {
      return res.status(404).json({ error: 'Clip not found' });
    }

    // Update clip-specific settings
    const { clipDuration, ...otherSettings } = settings;
    clip.processingSettings = otherSettings;
    clip.status = 'processing';
    await video.save();

    // Process the clip - ĐÂY CÓ VẤN ĐỀ
    const processor = new VideoProcessor(
      clip.clipPath, // Đảm bảo đường dẫn này tồn tại
      path.join(__dirname, '..', 'uploads', 'processed')
    );

    // Kiểm tra file tồn tại trước khi xử lý
    if (!fs.existsSync(clip.clipPath)) {
      console.error('Clip file not found:', clip.clipPath);
      return res.status(404).json({ error: 'Clip file not found' });
    }

    const processedClip = await processor.processClip(otherSettings, clip.clipPath);

    // Update clip information
    clip.clipName = path.basename(processedClip.path);
    clip.clipPath = processedClip.path;
    clip.duration = processedClip.duration;
    clip.resolution = processedClip.resolution;
    clip.aspectRatio = processedClip.aspectRatio;
    clip.hasBackgroundMusic = !!settings.backgroundMusic;
    clip.hasTextOverlay = !!settings.textOverlay?.content;
    clip.status = 'completed';

    video.status = video.clips.every(c => c.status === 'completed') ? 'completed' : 'split';
    await video.save();

    res.json({
      message: 'Clip processed successfully',
      clip: {
        clipName: clip.clipName,
        clipPath: clip.clipPath,
        duration: clip.duration,
        resolution: clip.resolution,
        aspectRatio: clip.aspectRatio,
        hasBackgroundMusic: clip.hasBackgroundMusic,
        hasTextOverlay: clip.hasTextOverlay
      }
    });
  } catch (error) {
    console.error('Process clip error:', error);
    if (req.params.videoId) {
      await Video.findByIdAndUpdate(req.params.videoId, { 
        'clips.$[elem].status': 'failed' 
      }, {
        arrayFilters: [{ 'elem._id': req.params.clipId }]
      });
    }
    res.status(500).json({ error: 'Internal server error during clip processing' });
  }
};

// Split video
exports.splitVideo = async (req, res, next) => {
  try {
    const { videoId } = req.params;

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({ error: 'Video not found' });
    }

    // Split video into clips (1-2 minutes)
    const processor = new VideoProcessor(
      video.originalPath,
      path.join(__dirname, '..', 'uploads', 'processed')
    );

    const clips = await processor.splitRandomClips(60, 120); // 1-2 minutes

    // Save clips info
    video.clips = clips.map((clip, index) => ({
      clipName: `Clip ${index + 1}`,
      clipPath: clip.path,
      duration: clip.duration,
      start: clip.start,
      end: clip.end,
      status: 'raw'
    }));

    video.status = 'split';
    await video.save();

    res.json({
      message: 'Video split successfully',
      clips: video.clips
    });
  } catch (error) {
    await Video.findByIdAndUpdate(req.params.videoId, { status: 'failed' });
    next(error);
  }
};

// Process video (existing, unchanged)
exports.processVideo = async (req, res, next) => {
  try {
    const { videoId } = req.params;
    const settings = req.body;

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({ error: 'Video not found' });
    }

    // Update processing settings
    const { clipDuration, ...otherSettings } = settings;
    video.processingSettings = otherSettings;
    video.status = 'processing';
    await video.save();

    // Process video
    const processor = new VideoProcessor(
      video.originalPath,
      path.join(__dirname, '..', 'uploads', 'processed')
    );

    const processedClips = await processor.processVideo(otherSettings);

    // Save processed clips info
    video.processedVideos = processedClips.map(clip => ({
      clipName: path.basename(clip.path),
      clipPath: clip.path,
      duration: clip.duration,
      resolution: clip.resolution,
      aspectRatio: clip.aspectRatio,
      hasBackgroundMusic: !!settings.backgroundMusic,
      hasTextOverlay: !!settings.textOverlay?.content
    }));

    video.status = 'completed';
    await video.save();

    res.json({
      message: 'Video processed successfully',
      clips: video.processedVideos
    });
  } catch (error) {
    await Video.findByIdAndUpdate(req.params.videoId, { status: 'failed' });
    next(error);
  }
};

// Get all videos for user
exports.getVideos = async (req, res, next) => {
  try {
    const videos = await Video.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .select('-processedVideos.clipPath');
    
    res.json(videos);
  } catch (error) {
    next(error);
  }
};

// Get single video
exports.getVideo = async (req, res, next) => {
  try {
    const video = await Video.findOne({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!video) {
      return res.status(404).json({ error: 'Video not found' });
    }

    res.json(video);
  } catch (error) {
    next(error);
  }
};

// Download processed video
exports.downloadVideo = async (req, res, next) => {
  try {
    const video = await Video.findOne({
      _id: req.params.videoId,
      userId: req.user.id
    });

    if (!video) {
      return res.status(404).json({ error: 'Video not found' });
    }

    const clip = video.clips.id(req.params.clipId) || video.processedVideos.id(req.params.clipId);
    if (!clip || !fs.existsSync(clip.clipPath)) {
      return res.status(404).json({ error: 'Clip not found' });
    }

    res.download(clip.clipPath, `${video.originalName}_clip_${clip.clipName}.mp4`);
  } catch (error) {
    next(error);
  }
};

const handleTokenFromQuery = (req) => {
  if (req.query.token) {
    try {
      const decoded = jwt.verify(req.query.token, process.env.JWT_SECRET);
      return decoded;
    } catch (error) {
      console.log('Invalid token in query parameter');
      return null;
    }
  }
  return null;
};


// Stream video
exports.streamVideo = async (req, res, next) => {
  try {
    console.log('Stream request:', req.params);
    
    const video = await Video.findById(req.params.videoId);

    if (!video) {
      console.error('Video not found:', req.params.videoId);
      return res.status(404).json({ error: 'Video not found' });
    }

    // Nếu có user, kiểm tra quyền sở hữu
    if (req.user && video.userId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const clip = video.clips.id(req.params.clipId);
    if (!clip) {
      console.error('Clip not found:', req.params.clipId);
      return res.status(404).json({ error: 'Clip not found' });
    }

    console.log('Clip path:', clip.clipPath);
    
    // Kiểm tra file tồn tại
    if (!fs.existsSync(clip.clipPath)) {
      console.error('Clip file not found:', clip.clipPath);
      return res.status(404).json({ error: 'Clip file not found' });
    }

    const stat = fs.statSync(clip.clipPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    console.log('File size:', fileSize, 'Range:', range);

    // Thiết lập headers
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Cache-Control', 'public, max-age=3600'); // Cache 1 hour

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      
      if (start >= fileSize) {
        res.status(416).json({
          error: 'Requested range not satisfiable',
          message: `Range start (${start}) exceeds file size (${fileSize})`
        });
        return;
      }

      const chunksize = (end - start) + 1;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', chunksize);
      res.status(206); // Partial Content

      const file = fs.createReadStream(clip.clipPath, { start, end });
      file.pipe(res);
    } else {
      res.setHeader('Content-Length', fileSize);
      res.status(200); // OK
      
      const file = fs.createReadStream(clip.clipPath);
      file.pipe(res);
    }
 } catch (error) {
    console.error('Stream video error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};