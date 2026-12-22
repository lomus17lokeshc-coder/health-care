import { isDBConnected } from '../config/db.js';
import { logger } from '../config/logger.js';

export function requireDatabase(_req, res, next) {
  if (!isDBConnected()) {
    return res.status(503).json({
      error: 'Database is temporarily unavailable. Please try again in a moment.',
    });
  }
  next();
}

export function errorHandler(err, req, res, _next) {
  logger.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    name: err.name,
    message: err.message,
  });

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded image must be smaller than 5 MB.' });
  }
  if (err.message && err.message.includes('Only JPEG, PNG, or WEBP')) {
    return res.status(400).json({ error: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid record identifier.' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'A conflicting record already exists.' });
  }

  const status = err.statusCode || 500;
  return res.status(status).json({
    error: status >= 500 ? 'An unexpected server error occurred. Please try again.' : err.message,
  });
}
