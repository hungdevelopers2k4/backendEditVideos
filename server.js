const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

// Load env variables
dotenv.config();

// Connect to MongoDB (removed deprecated options)
mongoose.connect(process.env.MONGODB_URI)
.then(() => console.log('MongoDB connected successfully'))
.catch(err => console.error('MongoDB connection error:', err));

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50gb' }));
app.use(express.urlencoded({ extended: true, limit: '50gb' }));

// Serve static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use((req, res, next) => {
  // Decode URL parameters for Unicode support
  if (req.url) {
    req.url = decodeURIComponent(req.url);
  }
  next();
});
app.use(express.json({ 
  limit: '50gb',
  type: 'application/json'
}));
app.use(express.urlencoded({ 
  extended: true, 
  limit: '50gb',
  type: 'application/x-www-form-urlencoded'
}))
// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api', require('./routes/videoRoutes'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Server is running' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "Not Found" });
});

// Error handling middleware
app.use(require('./middleware/errorHandler'));

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});


