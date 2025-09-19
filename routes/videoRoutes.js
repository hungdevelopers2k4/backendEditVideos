const express = require('express');
const router = express.Router();
const videoController = require('../controllers/videoController');
const { uploadVideo, uploadAudio, checkDiskSpace } = require('../middleware/upload');
const auth = require('../middleware/auth');

router.use(auth);

const optionalAuth = (req, res, next) => {

  if (req.headers.authorization) {
    return auth(req, res, next);
  }
  next();
};

router.post('/upload', checkDiskSpace, uploadVideo, videoController.uploadVideo);

router.post('/upload-music', checkDiskSpace, uploadAudio, (req, res) => {
  res.json({
    message: 'Music uploaded successfully',
    path: req.file.path,
    filename: req.file.filename
  });
});

router.post('/process/:videoId', videoController.processVideo);

router.get('/videos', videoController.getVideos);

router.get('/videos/:id', videoController.getVideo);

router.get('/videos/:videoId/download/:clipId', videoController.downloadVideo);

router.get('/videos/:videoId/stream/:clipId', optionalAuth, videoController.streamVideo);

router.post('/process/:videoId/clip/:clipId', videoController.processClip);
module.exports = router;