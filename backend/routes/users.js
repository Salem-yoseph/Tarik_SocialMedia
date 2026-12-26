const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { handleSingleImageUpload, deleteLocalUpload } = require('../middleware/upload');
const { parsePositiveInt, isSafeImageUrl, formatPublicUser } = require('../utils/validation');

const router = express.Router();

const USER_WITH_STATS_SELECT = `
  SELECT
    u.id,
    u.username,
    u.full_name,
    u.bio,
    u.avatar_url,
    u.created_at,
    (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
    (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
    (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS following_count,
    EXISTS (
      SELECT 1 FROM follows f WHERE f.follower_id = @viewerId AND f.following_id = u.id
    ) AS is_following
  FROM users u
`;

function findUserRow(identifier, viewerId) {
  const id = parsePositiveInt(identifier);
  if (id) {
    return db
      .prepare(`${USER_WITH_STATS_SELECT} WHERE u.id = @id`)
      .get({ id, viewerId: viewerId || 0 });
  }
  return db
    .prepare(`${USER_WITH_STATS_SELECT} WHERE u.username = @username`)
    .get({ username: String(identifier).trim(), viewerId: viewerId || 0 });
}

// GET /api/users/suggested
router.get('/suggested', optionalAuth, (req, res, next) => {
  try {
    const viewerId = req.user ? req.user.id : 0;
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 15) : 5;

    const rows = db
      .prepare(
        `${USER_WITH_STATS_SELECT}
         WHERE u.id != @viewerId
         ORDER BY is_following ASC, followers_count DESC, u.created_at DESC
         LIMIT @limit`
      )
      .all({ viewerId, limit });

    return res.json({ users: rows.map(formatPublicUser) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/users/me (also PATCH)
function handleUpdateMe(req, res, next) {
  try {
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!current) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(404).json({ error: 'User not found.' });
    }

    const fullName =
      req.body.fullName !== undefined || req.body.full_name !== undefined
        ? String(req.body.fullName ?? req.body.full_name ?? '').trim()
        : current.full_name;
    const bio = req.body.bio !== undefined ? String(req.body.bio || '').trim() : current.bio;
    const removeAvatar =
      String(req.body.removeAvatar || '').toLowerCase() === 'true' || req.body.removeAvatar === true;

    if (fullName.length < 2 || fullName.length > 60) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Full name must be between 2 and 60 characters.' });
    }
    if (bio.length > 260) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Bio cannot exceed 260 characters.' });
    }

    let avatarUrl = current.avatar_url || '';
    let oldAvatarToDelete = null;

    if (req.file) {
      oldAvatarToDelete = current.avatar_url;
      avatarUrl = `/uploads/${req.file.filename}`;
    } else if (removeAvatar) {
      oldAvatarToDelete = current.avatar_url;
      avatarUrl = '';
    } else if (req.body.avatarUrl !== undefined || req.body.avatar_url !== undefined) {
      const nextAvatar = String(req.body.avatarUrl ?? req.body.avatar_url ?? '').trim();
      if (!nextAvatar) {
        oldAvatarToDelete = current.avatar_url;
        avatarUrl = '';
      } else if (!isSafeImageUrl(nextAvatar)) {
        return res.status(400).json({ error: 'Please provide a valid HTTP/HTTPS avatar URL.' });
      } else if (nextAvatar !== current.avatar_url) {
        oldAvatarToDelete = current.avatar_url;
        avatarUrl = nextAvatar;
      }
    }

    db.prepare('UPDATE users SET full_name = ?, bio = ?, avatar_url = ? WHERE id = ?').run(
      fullName,
      bio,
      avatarUrl,
      req.user.id
    );

    if (oldAvatarToDelete && oldAvatarToDelete !== avatarUrl) {
      deleteLocalUpload(oldAvatarToDelete);
    }

    const updated = findUserRow(req.user.id, req.user.id);
    return res.json({
      user: {
        ...formatPublicUser(updated),
        email: current.email,
        emailVerified: Boolean(current.email_verified),
      },
    });
  } catch (err) {
    if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
    return next(err);
  }
}

router.put('/me', requireAuth, handleSingleImageUpload('avatar'), handleUpdateMe);
router.patch('/me', requireAuth, handleSingleImageUpload('avatar'), handleUpdateMe);

// GET /api/users/:identifier
router.get('/:identifier', optionalAuth, (req, res, next) => {
  try {
    const viewerId = req.user ? req.user.id : 0;
    const row = findUserRow(req.params.identifier, viewerId);
    if (!row) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: formatPublicUser(row) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/users/:identifier/followers
router.get('/:identifier/followers', optionalAuth, (req, res, next) => {
  try {
    const viewerId = req.user ? req.user.id : 0;
    const target = findUserRow(req.params.identifier, viewerId);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const rows = db
      .prepare(
        `${USER_WITH_STATS_SELECT}
         JOIN follows fl ON fl.follower_id = u.id
         WHERE fl.following_id = @targetId
         ORDER BY fl.created_at DESC`
      )
      .all({ targetId: target.id, viewerId });
    return res.json({ users: rows.map(formatPublicUser) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/users/:identifier/following
router.get('/:identifier/following', optionalAuth, (req, res, next) => {
  try {
    const viewerId = req.user ? req.user.id : 0;
    const target = findUserRow(req.params.identifier, viewerId);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const rows = db
      .prepare(
        `${USER_WITH_STATS_SELECT}
         JOIN follows fl ON fl.following_id = u.id
         WHERE fl.follower_id = @targetId
         ORDER BY fl.created_at DESC`
      )
      .all({ targetId: target.id, viewerId });
    return res.json({ users: rows.map(formatPublicUser) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/users/:id/follow
router.post('/:id/follow', requireAuth, (req, res, next) => {
  try {
    const targetId = parsePositiveInt(req.params.id);
    if (!targetId) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(targetId);
    if (!exists) {
      return res.status(404).json({ error: 'User not found.' });
    }

    db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)').run(
      req.user.id,
      targetId
    );

    const { followersCount } = db
      .prepare('SELECT COUNT(*) AS followersCount FROM follows WHERE following_id = ?')
      .get(targetId);
    const { myFollowingCount } = db
      .prepare('SELECT COUNT(*) AS myFollowingCount FROM follows WHERE follower_id = ?')
      .get(req.user.id);

    return res.json({
      userId: targetId,
      isFollowing: true,
      followersCount: Number(followersCount),
      myFollowingCount: Number(myFollowingCount),
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/users/:id/follow
router.delete('/:id/follow', requireAuth, (req, res, next) => {
  try {
    const targetId = parsePositiveInt(req.params.id);
    if (!targetId) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(targetId);
    if (!exists) {
      return res.status(404).json({ error: 'User not found.' });
    }

    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(
      req.user.id,
      targetId
    );

    const { followersCount } = db
      .prepare('SELECT COUNT(*) AS followersCount FROM follows WHERE following_id = ?')
      .get(targetId);
    const { myFollowingCount } = db
      .prepare('SELECT COUNT(*) AS myFollowingCount FROM follows WHERE follower_id = ?')
      .get(req.user.id);

    return res.json({
      userId: targetId,
      isFollowing: false,
      followersCount: Number(followersCount),
      myFollowingCount: Number(myFollowingCount),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
