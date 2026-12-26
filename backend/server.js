const path = require('path');
const express = require('express');
const cors = require('cors');
const { ROOT_DIR, UPLOAD_DIR, PORT } = require('./config');

// Ensure SQLite schema and initial seed run at startup
require('./db');

const authRoutes = require('./routes/auth');
const postsRoutes = require('./routes/posts');
const { postCommentsRouter, commentsRouter } = require('./routes/comments');
const usersRoutes = require('./routes/users');
const searchRoutes = require('./routes/search');

const app = express();

// Security & parsing middleware
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Light security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Static assets
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(ROOT_DIR, 'public')));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/posts/:id/comments', postCommentsRouter);
app.use('/api/posts', postsRoutes);
app.use('/api/comments', commentsRouter);
app.use('/api/users', usersRoutes);
app.use('/api/search', searchRoutes);

// 404 for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Pretty profile route support (/profile/:username)
app.get('/profile/:username', (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'public', 'profile.html'));
});

// Central error handler
app.use((err, _req, res, _next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  console.error('[Server Error]', err);
  const status = err.status || 500;
  const message = status >= 500 ? 'Something went wrong on the server.' : err.message;
  return res.status(status).json({ error: message });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Pulse Social server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
