const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parsePositiveInt, formatComment } = require('../utils/validation');

const postCommentsRouter = express.Router({ mergeParams: true });
const commentsRouter = express.Router();

const COMMENT_SELECT = `
  SELECT
    c.id,
    c.post_id,
    c.user_id,
    c.content,
    c.created_at,
    u.username,
    u.full_name,
    u.avatar_url
  FROM comments c
  JOIN users u ON u.id = c.user_id
`;

// GET /api/posts/:id/comments
postCommentsRouter.get('/', (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }
    const postExists = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!postExists) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const rows = db
      .prepare(`${COMMENT_SELECT} WHERE c.post_id = ? ORDER BY c.created_at ASC, c.id ASC`)
      .all(postId);

    return res.json({
      comments: rows.map(formatComment),
      total: rows.length,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/posts/:id/comments
postCommentsRouter.post('/', requireAuth, (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }
    const content = String(req.body.content || '').trim();
    if (!content) {
      return res.status(400).json({ error: 'Comment cannot be empty.' });
    }
    if (content.length > 500) {
      return res.status(400).json({ error: 'Comment cannot exceed 500 characters.' });
    }

    const postExists = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!postExists) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const result = db
      .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
      .run(postId, req.user.id, content);

    const row = db
      .prepare(`${COMMENT_SELECT} WHERE c.id = ?`)
      .get(Number(result.lastInsertRowid));
    const { count } = db
      .prepare('SELECT COUNT(*) AS count FROM comments WHERE post_id = ?')
      .get(postId);

    return res.status(201).json({
      comment: formatComment(row),
      commentsCount: Number(count),
    });
  } catch (err) {
    return next(err);
  }
});

function deleteCommentHandler(req, res, next) {
  try {
    const commentId = parsePositiveInt(req.params.commentId || req.params.id);
    if (!commentId) {
      return res.status(400).json({ error: 'Invalid comment ID.' });
    }

    const existing = db.prepare('SELECT id, post_id, user_id FROM comments WHERE id = ?').get(commentId);
    if (!existing) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }

    db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
    const { count } = db
      .prepare('SELECT COUNT(*) AS count FROM comments WHERE post_id = ?')
      .get(existing.post_id);

    return res.json({
      deleted: true,
      id: commentId,
      postId: existing.post_id,
      commentsCount: Number(count),
    });
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/posts/:id/comments/:commentId
postCommentsRouter.delete('/:commentId', requireAuth, deleteCommentHandler);
// DELETE /api/comments/:id
commentsRouter.delete('/:id', requireAuth, deleteCommentHandler);

module.exports = {
  postCommentsRouter,
  commentsRouter,
};
