const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { isValidUsername, isValidEmail, formatPublicUser, formatUser } = require('../utils/validation');

const router = express.Router();

function getUserWithCounts(userId) {
  return db
    .prepare(
      `SELECT u.id, u.username, u.email, u.full_name, u.bio, u.avatar_url, u.created_at,
        (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
        (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
        (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS following_count
       FROM users u
       WHERE u.id = ?`
    )
    .get(userId);
}

router.post('/register', async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const fullName = String(req.body.fullName || req.body.full_name || '').trim();
    const password = String(req.body.password || '');

    const fieldErrors = {};
    if (!isValidUsername(username)) {
      fieldErrors.username = 'Username must be 3–30 characters using letters, numbers, dots, or underscores.';
    }
    if (!isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email address.';
    }
    if (fullName.length < 2 || fullName.length > 60) {
      fieldErrors.fullName = 'Full name must be between 2 and 60 characters.';
    }
    if (password.length < 6 || password.length > 100) {
      fieldErrors.password = 'Password must be at least 6 characters long.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return res.status(400).json({
        error: Object.values(fieldErrors)[0],
        fieldErrors,
      });
    }

    const existingUsername = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existingUsername) {
      return res.status(409).json({
        error: 'That username is already taken.',
        fieldErrors: { username: 'That username is already taken.' },
      });
    }

    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingEmail) {
      return res.status(409).json({
        error: 'An account with that email already exists.',
        fieldErrors: { email: 'An account with that email already exists.' },
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, full_name, bio, avatar_url)
         VALUES (?, ?, ?, ?, '', '')`
      )
      .run(username, email, passwordHash, fullName);

    const row = getUserWithCounts(result.lastInsertRowid);
    const token = signToken(row.id);

    return res.status(201).json({
      token,
      user: {
        ...formatUser(row),
        postsCount: Number(row.posts_count ?? 0),
        followersCount: Number(row.followers_count ?? 0),
        followingCount: Number(row.following_count ?? 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const identifier = String(
      req.body.identifier || req.body.email || req.body.username || ''
    ).trim();
    const password = String(req.body.password || '');

    if (!identifier || !password) {
      return res.status(400).json({
        error: 'Please enter both your email/username and password.',
      });
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ? OR username = ? LIMIT 1')
      .get(identifier.toLowerCase(), identifier);

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid credentials. Please check your login details.' });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials. Please check your login details.' });
    }

    const fullRow = getUserWithCounts(userRow.id);
    const token = signToken(fullRow.id);

    return res.json({
      token,
      user: {
        ...formatUser(fullRow),
        postsCount: Number(fullRow.posts_count ?? 0),
        followersCount: Number(fullRow.followers_count ?? 0),
        followingCount: Number(fullRow.following_count ?? 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res, next) => {
  try {
    const row = getUserWithCounts(req.user.id);
    if (!row) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({
      user: {
        ...formatPublicUser(row),
        email: row.email,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
