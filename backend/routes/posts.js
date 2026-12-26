const express = require('express');
const db = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { handleSingleImageUpload, deleteLocalUpload } = require('../middleware/upload');
const { parsePositiveInt, isSafeImageUrl, formatPost } = require('../utils/validation');

const router = express.Router();

const BASE_POST_SELECT = `
  SELECT
    p.id,
    p.user_id,
    p.content,
    p.image_url,
    p.created_at,
    p.updated_at,
    u.username,
    u.full_name,
    u.avatar_url,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
    EXISTS (
      SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = @viewerId
    ) AS is_liked,
    EXISTS (
      SELECT 1 FROM follows f WHERE f.follower_id = @viewerId AND f.following_id = p.user_id
    ) AS is_following_author
  FROM posts p
  JOIN users u ON u.id = p.user_id
`;

function getPostById(postId, viewerId) {
  const row = db
    .prepare(`${BASE_POST_SELECT} WHERE p.id = @postId`)
    .get({ postId, viewerId: viewerId || 0 });
  return row ? formatPost(row) : null;
}

router.get('/', optionalAuth, (req, res, next) => {
  try {
    const feed = String(req.query.feed || 'explore').toLowerCase();
    const limitRaw = Number(req.query.limit);
    const offsetRaw = Number(req.query.offset);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 30) : 10;
    const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;
    const viewerId = req.user ? req.user.id : 0;

    let whereSql = '';
    const params = { viewerId, limit, offset };

    if (req.query.userId !== undefined) {
      const targetUserId = parsePositiveInt(req.query.userId);
      if (!targetUserId) {
        return res.status(400).json({ error: 'Invalid userId parameter.' });
      }
      whereSql = 'WHERE p.user_id = @targetUserId';
      params.targetUserId = targetUserId;
    } else if (req.query.username) {
      whereSql = 'WHERE u.username = @username';
      params.username = String(req.query.username).trim();
    } else if (feed === 'following') {
      if (!req.user) {
        return res.status(401).json({ error: 'Sign in to view your Following feed.' });
      }
      whereSql = `WHERE p.user_id IN (SELECT following_id FROM follows WHERE follower_id = @viewerId)`;
    }

    const totalRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM posts p
         JOIN users u ON u.id = p.user_id
         ${whereSql}`
      )
      .get(params);

    const rows = db
      .prepare(
        `${BASE_POST_SELECT}
         ${whereSql}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT @limit OFFSET @offset`
      )
      .all(params);

    const total = Number(totalRow.total || 0);
    const posts = rows.map(formatPost);
    const hasMore = offset + posts.length < total;

    return res.json({
      posts,
      total,
      limit,
      offset,
      hasMore,
      nextOffset: hasMore ? offset + posts.length : null,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', optionalAuth, (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }
    const post = getPostById(postId, req.user ? req.user.id : 0);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    return res.json({ post });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireAuth, handleSingleImageUpload('image'), (req, res, next) => {
  try {
    const content = String(req.body.content || '').trim();
    const rawImageUrl = String(req.body.imageUrl || req.body.image_url || '').trim();

    let imageUrl = null;
    if (req.file) {
      imageUrl = `/uploads/${req.file.filename}`;
    } else if (rawImageUrl) {
      if (!isSafeImageUrl(rawImageUrl)) {
        return res.status(400).json({ error: 'Please provide a valid HTTP/HTTPS image URL.' });
      }
      imageUrl = rawImageUrl;
    }

    if (!content && !imageUrl) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Write something or attach an image to publish a post.' });
    }

    if (content.length > 1500) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Post content cannot exceed 1,500 characters.' });
    }

    const result = db
      .prepare('INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)')
      .run(req.user.id, content, imageUrl);

    const post = getPostById(Number(result.lastInsertRowid), req.user.id);
    return res.status(201).json({ post });
  } catch (err) {
    if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
    return next(err);
  }
});

function handleUpdatePost(req, res, next) {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Invalid post ID.' });
    }

    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
    if (!existing) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (existing.user_id !== req.user.id) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(403).json({ error: 'You can only edit your own posts.' });
    }

    const hasContent = req.body.content !== undefined;
    const content = hasContent ? String(req.body.content || '').trim() : existing.content;
    const removeImage = String(req.body.removeImage || '').toLowerCase() === 'true' || req.body.removeImage === true;

    let imageUrl = existing.image_url;
    let oldImageToDelete = null;

    if (req.file) {
      oldImageToDelete = existing.image_url;
      imageUrl = `/uploads/${req.file.filename}`;
    } else if (removeImage) {
      oldImageToDelete = existing.image_url;
      imageUrl = null;
    } else if (req.body.imageUrl !== undefined || req.body.image_url !== undefined) {
      const nextUrl = String(req.body.imageUrl ?? req.body.image_url ?? '').trim();
      if (!nextUrl) {
        oldImageToDelete = existing.image_url;
        imageUrl = null;
      } else if (!isSafeImageUrl(nextUrl)) {
        return res.status(400).json({ error: 'Please provide a valid HTTP/HTTPS image URL.' });
      } else if (nextUrl !== existing.image_url) {
        oldImageToDelete = existing.image_url;
        imageUrl = nextUrl;
      }
    }

    if (!content && !imageUrl) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Post must contain text or an image.' });
    }

    if (content.length > 1500) {
      if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
      return res.status(400).json({ error: 'Post content cannot exceed 1,500 characters.' });
    }

    db.prepare(
      `UPDATE posts
       SET content = ?, image_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(content, imageUrl, postId);

    if (oldImageToDelete && oldImageToDelete !== imageUrl) {
      deleteLocalUpload(oldImageToDelete);
    }

    const post = getPostById(postId, req.user.id);
    return res.json({ post });
  } catch (err) {
    if (req.file) deleteLocalUpload(`/uploads/${req.file.filename}`);
    return next(err);
  }
}

router.put('/:id', requireAuth, handleSingleImageUpload('image'), handleUpdatePost);
router.patch('/:id', requireAuth, handleSingleImageUpload('image'), handleUpdatePost);

router.delete('/:id', requireAuth, (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }

    const existing = db.prepare('SELECT id, user_id, image_url FROM posts WHERE id = ?').get(postId);
    if (!existing) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own posts.' });
    }

    db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
    deleteLocalUpload(existing.image_url);

    return res.json({ deleted: true, id: postId });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/like', requireAuth, (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }

    const exists = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!exists) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    db.prepare('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?, ?)').run(
      req.user.id,
      postId
    );
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?').get(postId);

    return res.json({ postId, isLiked: true, likesCount: Number(count) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/like', requireAuth, (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }

    const exists = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!exists) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(req.user.id, postId);
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?').get(postId);

    return res.json({ postId, isLiked: false, likesCount: Number(count) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
