const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../utils/email');
const { isValidUsername, isValidEmail, formatPublicUser, formatUser } = require('../utils/validation');

const router = express.Router();

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function getUserWithCounts(userId) {
  return db
    .prepare(
      `SELECT u.id, u.username, u.email, u.full_name, u.bio, u.avatar_url, u.email_verified, u.created_at,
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
    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();

    const result = db
      .prepare(
        `INSERT INTO users (
           username, email, password_hash, full_name, bio, avatar_url,
           email_verified, verification_token, verification_token_expires
         )
         VALUES (?, ?, ?, ?, '', '', 0, ?, ?)`
      )
      .run(username, email, passwordHash, fullName, verificationToken, verificationExpires);

    const row = getUserWithCounts(result.lastInsertRowid);
    const token = signToken(row.id);

    const emailResult = await sendVerificationEmail({
      to: row.email,
      fullName: row.full_name,
      token: verificationToken,
    });

    return res.status(201).json({
      token,
      emailVerificationSent: emailResult.sent,
      message: emailResult.sent
        ? 'Account created! Please check your email to verify your address.'
        : 'Account created! Verification link logged to the server console (local dev mode).',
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
        emailVerified: Boolean(row.email_verified),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/verify-email', (req, res, next) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) {
      return res.status(400).json({ error: 'Verification token is required.' });
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE verification_token = ? LIMIT 1')
      .get(token);

    if (!userRow) {
      return res.status(400).json({ error: 'Invalid or already used verification token.' });
    }

    if (
      userRow.verification_token_expires &&
      new Date(userRow.verification_token_expires).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Verification link has expired. Please request a new one.' });
    }

    db.prepare(
      `UPDATE users
       SET email_verified = 1,
           verification_token = NULL,
           verification_token_expires = NULL
       WHERE id = ?`
    ).run(userRow.id);

    const updated = getUserWithCounts(userRow.id);
    return res.json({
      verified: true,
      message: 'Your email address has been verified.',
      user: {
        ...formatUser(updated),
        postsCount: Number(updated.posts_count ?? 0),
        followersCount: Number(updated.followers_count ?? 0),
        followingCount: Number(updated.following_count ?? 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/resend-verification', requireAuth, async (req, res, next) => {
  try {
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!userRow) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (userRow.email_verified) {
      return res.json({ message: 'Your email address is already verified.', alreadyVerified: true });
    }

    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();

    db.prepare(
      `UPDATE users
       SET verification_token = ?, verification_token_expires = ?
       WHERE id = ?`
    ).run(verificationToken, verificationExpires, userRow.id);

    const emailResult = await sendVerificationEmail({
      to: userRow.email,
      fullName: userRow.full_name,
      token: verificationToken,
    });

    return res.json({
      emailVerificationSent: emailResult.sent,
      message: emailResult.sent
        ? 'Verification email sent. Please check your inbox.'
        : 'Verification link logged to the server console (local dev mode).',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const userRow = db.prepare('SELECT * FROM users WHERE email = ? LIMIT 1').get(email);
    let emailSent = false;

    if (userRow) {
      const resetToken = generateToken();
      const resetExpires = new Date(Date.now() + RESET_TTL_MS).toISOString();

      db.prepare(
        `UPDATE users
         SET reset_token = ?, reset_token_expires = ?
         WHERE id = ?`
      ).run(resetToken, resetExpires, userRow.id);

      const emailResult = await sendPasswordResetEmail({
        to: userRow.email,
        fullName: userRow.full_name,
        token: resetToken,
      });
      emailSent = emailResult.sent;
    }

    return res.json({
      emailSent,
      message: 'If an account with that email exists, a password reset link has been sent.',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const token = String(req.body.token || '').trim();
    const password = String(req.body.password || req.body.newPassword || '');

    if (!token) {
      return res.status(400).json({ error: 'Password reset token is required.' });
    }
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE reset_token = ? LIMIT 1')
      .get(token);

    if (!userRow) {
      return res.status(400).json({ error: 'Invalid or already used password reset token.' });
    }

    if (
      userRow.reset_token_expires &&
      new Date(userRow.reset_token_expires).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Password reset link has expired. Please request a new one.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    db.prepare(
      `UPDATE users
       SET password_hash = ?,
           reset_token = NULL,
           reset_token_expires = NULL
       WHERE id = ?`
    ).run(passwordHash, userRow.id);

    return res.json({
      reset: true,
      message: 'Your password has been updated. You can now sign in with your new password.',
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
