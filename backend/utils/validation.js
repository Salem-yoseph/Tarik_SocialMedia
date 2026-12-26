const USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function parsePositiveInt(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    if (Number.isSafeInteger(n) && n > 0) return n;
  }
  return null;
}

function isValidUsername(username) {
  return typeof username === 'string' && USERNAME_REGEX.test(username.trim());
}

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim()) && email.trim().length <= 120;
}

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length > 1000) return false;
  // Allow local uploaded images strictly under /uploads/ with no traversal
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    bio: row.bio || '',
    avatarUrl: row.avatar_url || '',
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  };
}

function formatPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    bio: row.bio || '',
    avatarUrl: row.avatar_url || '',
    createdAt: row.created_at,
    postsCount: Number(row.posts_count ?? 0),
    followersCount: Number(row.followers_count ?? 0),
    followingCount: Number(row.following_count ?? 0),
    isFollowing: Boolean(row.is_following),
  };
}

function formatPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    content: row.content,
    imageUrl: row.image_url || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: {
      id: row.user_id,
      username: row.username,
      fullName: row.full_name,
      avatarUrl: row.avatar_url || '',
      isFollowing: Boolean(row.is_following_author),
    },
    likesCount: Number(row.likes_count ?? 0),
    commentsCount: Number(row.comments_count ?? 0),
    isLiked: Boolean(row.is_liked),
  };
}

function formatComment(row) {
  if (!row) return null;
  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    content: row.content,
    createdAt: row.created_at,
    author: {
      id: row.user_id,
      username: row.username,
      fullName: row.full_name,
      avatarUrl: row.avatar_url || '',
    },
  };
}

module.exports = {
  parsePositiveInt,
  isValidUsername,
  isValidEmail,
  isSafeImageUrl,
  formatUser,
  formatPublicUser,
  formatPost,
  formatComment,
};
