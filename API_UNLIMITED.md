# VideoSplit Unlimited API

## Overview
This API allows unlimited video uploads and processing with no file size restrictions.

## Key Features
- No file size limits for video uploads
- Stream video instead of downloading
- Automatic disk space management
- Scheduled cleanup of old files

## Important Notes
1. Ensure your server has sufficient disk space
2. Large files will take longer to process
3. Consider using streaming for large videos
4. Monitor disk usage regularly

## Endpoints
- `POST /api/upload` - Upload unlimited size videos
- `GET /api/videos/:id/stream/:clipId` - Stream processed videos
