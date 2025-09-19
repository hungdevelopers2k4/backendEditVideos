const errorHandler = (err, req, res, next) => {
  console.error(err.stack);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ 
      error: 'Request entity too large',
      message: 'The video file is too large to process. Please try a smaller file or contact support for large file processing.'
    });
  }

  if (err.message === 'Only video files are allowed!' || 
      err.message === 'Only audio files are allowed!') {
    return res.status(400).json({ error: err.message });
  }

  res.status(500).json({ error: 'Something went wrong!' });
};

module.exports = errorHandler;