const express = require('express');
const db = require('../db');
const { optionalAuth } = require('../middleware/auth');
const { formatPublicUser, formatPost } = require('../utils/validation');

const router = express.Router();

function escapeLike(input) {
  return input.replace(/[\\%_]/g, '\\$&');
}

router.get('/', optionalAuth, (req, res, next) => {
  try {
    const rawQuery = String(req.query.q || '').trim();
    if (!rawQuery) {
      return res.json({ query: '', users: [], posts: [] });
    }

    const viewerId = req.user ? req.user.id : 0;
    const pattern = `%${escapeLike(rawQuery.slice(0, 100))}%`;

    const users = db
      .prepare(
        `SELECT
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
        WHERE u.username LIKE @pattern ESCAPE '\\'
           OR u.full_name LIKE @pattern ESCAPE '\\'
        ORDER BY followers_count DESC, u.username ASC
        LIMIT 8`
      )
      .all({ pattern, viewerId })
      .map(formatPublicUser);

    const posts = db
      .prepare(
        `SELECT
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
        WHERE p.content LIKE @pattern ESCAPE '\\'
           OR u.username LIKE @pattern ESCAPE '\\'
           OR u.full_name LIKE @pattern ESCAPE '\\'
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT 12`
      )
      .all({ pattern, viewerId })
      .map(formatPost);

    return res.json({ query: rawQuery, users, posts });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
