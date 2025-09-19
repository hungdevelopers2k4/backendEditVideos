const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  originalPath: {
    type: String,
    required: true
  },
  processedVideos: [{
    clipName: String,
    clipPath: String,
    duration: Number,
    resolution: String,
    aspectRatio: String,
    hasBackgroundMusic: Boolean,
    hasTextOverlay: Boolean,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  clips: [{
    clipName: String,
    clipPath: String,
    duration: Number,
    start: Number,
    end: Number,
    resolution: String,
    aspectRatio: String,
    hasBackgroundMusic: Boolean,
    hasTextOverlay: Boolean,
    status: {
      type: String,
      enum: ['raw', 'processing', 'completed', 'failed'],
      default: 'raw'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  processingSettings: {
    clipDuration: {
      min: Number,
      max: Number
    },
    outputResolution: String,
    aspectRatio: String,
    backgroundMusic: String,
    textOverlay: {
      content: String,
      position: String,
      fontSize: Number,
      color: String
    }
  },
  status: {
    type: String,
    enum: ['uploading', 'uploaded', 'split', 'processing', 'completed', 'failed'],
    default: 'uploaded'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Video', videoSchema);