const { body, validationResult } = require('express-validator');

// Validation rules for user registration
exports.validateRegistration = [
  body('username')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters')
    .isAlphanumeric()
    .withMessage('Username can only contain letters and numbers'),
  
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
];

// Validation rules for video processing settings
exports.validateProcessingSettings = [
  body('clipDuration.min')
    .isFloat({ min: 0.1, max: 10 })
    .withMessage('Minimum clip duration must be between 0.1 and 10 minutes'),
  
  body('clipDuration.max')
    .isFloat({ min: 0.1, max: 10 })
    .withMessage('Maximum clip duration must be between 0.1 and 10 minutes')
    .custom((value, { req }) => {
      if (parseFloat(value) <= parseFloat(req.body.clipDuration.min)) {
        throw new Error('Maximum clip duration must be greater than minimum duration');
      }
      return true;
    }),
  
  body('outputResolution')
    .optional()
    .isIn(['original', '720p', '1080p', '2K', '4K'])
    .withMessage('Invalid output resolution'),
  
  body('aspectRatio')
    .optional()
    .isIn(['original', '9:16', '16:9', '1:1', '4:5'])
    .withMessage('Invalid aspect ratio'),
  
  body('textOverlay.content')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Text content cannot exceed 100 characters'),
  
  body('textOverlay.fontSize')
    .optional()
    .isInt({ min: 10, max: 100 })
    .withMessage('Font size must be between 10 and 100'),
  
  body('textOverlay.position')
    .optional()
    .isIn(['top-left', 'top-center', 'top-right', 'center', 'bottom-left', 'bottom-center', 'bottom-right'])
    .withMessage('Invalid text position')
];

// Check for validation errors
exports.checkValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};


