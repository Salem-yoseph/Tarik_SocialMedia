const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const { DB_PATH } = require('./config');

const db = new Database(DB_PATH);

// Enable WAL mode and foreign key constraints
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

function initializeSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      PRIMARY KEY (follower_id, following_id),
      CHECK (follower_id != following_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_posts_user_id ON posts(user_id);
    CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_post_id ON comments(post_id);
    CREATE INDEX IF NOT EXISTS idx_likes_post_id ON likes(post_id);
    CREATE INDEX IF NOT EXISTS idx_follows_following_id ON follows(following_id);
  `);
}

function minutesAgoIso(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function seedIfEmpty() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (count > 0) {
    return;
  }

  const demoPasswordHash = bcrypt.hashSync('Password123!', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (username, email, password_hash, full_name, bio, avatar_url, created_at)
    VALUES (@username, @email, @password_hash, @full_name, @bio, @avatar_url, @created_at)
  `);

  const insertPost = db.prepare(`
    INSERT INTO posts (user_id, content, image_url, created_at, updated_at)
    VALUES (@user_id, @content, @image_url, @created_at, @updated_at)
  `);

  const insertComment = db.prepare(`
    INSERT INTO comments (post_id, user_id, content, created_at)
    VALUES (@post_id, @user_id, @content, @created_at)
  `);

  const insertLike = db.prepare(`
    INSERT OR IGNORE INTO likes (user_id, post_id, created_at)
    VALUES (?, ?, ?)
  `);

  const insertFollow = db.prepare(`
    INSERT OR IGNORE INTO follows (follower_id, following_id, created_at)
    VALUES (?, ?, ?)
  `);

  const seedTransaction = db.transaction(() => {
    const mayaId = insertUser.run({
      username: 'maya.lin',
      email: 'maya@pulse.dev',
      password_hash: demoPasswordHash,
      full_name: 'Maya Lin',
      bio: 'Landscape photographer & coffee nerd. Chasing morning fog and good espresso around the Pacific Northwest.',
      avatar_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 18),
    }).lastInsertRowid;

    const danielId = insertUser.run({
      username: 'daniel.okafor',
      email: 'daniel@pulse.dev',
      password_hash: demoPasswordHash,
      full_name: 'Daniel Okafor',
      bio: 'Full-stack engineer building tiny fast web apps. Writing about SQLite, UI craft, and late-night coding playlists.',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 14),
    }).lastInsertRowid;

    const elenaId = insertUser.run({
      username: 'elena.rossi',
      email: 'elena@pulse.dev',
      password_hash: demoPasswordHash,
      full_name: 'Elena Rossi',
      bio: 'Food stylist & weekend runner. Sharing seasonal bowls, coastal hikes, and simple Mediterranean recipes.',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 10),
    }).lastInsertRowid;

    // Seed social graph
    insertFollow.run(mayaId, danielId, minutesAgoIso(60 * 24 * 9));
    insertFollow.run(mayaId, elenaId, minutesAgoIso(60 * 24 * 8));
    insertFollow.run(danielId, mayaId, minutesAgoIso(60 * 24 * 7));
    insertFollow.run(elenaId, mayaId, minutesAgoIso(60 * 24 * 6));
    insertFollow.run(elenaId, danielId, minutesAgoIso(60 * 24 * 5));

    // Seed 6 realistic posts with verified HTTP 200 Unsplash URLs
    const post1 = insertPost.run({
      user_id: mayaId,
      content: 'Caught the valley right as the mist lifted at sunrise. Worth every minute of the 4:30 AM alarm and cold fingers.',
      image_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=900&q=80',
      created_at: minutesAgoIso(45),
      updated_at: minutesAgoIso(45),
    }).lastInsertRowid;

    const post2 = insertPost.run({
      user_id: danielId,
      content: 'Morning flat white before refactoring the query layer. Funny how switching SQLite to WAL mode + proper indexes shaved 80ms off every feed load.',
      image_url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=900&q=80',
      created_at: minutesAgoIso(130),
      updated_at: minutesAgoIso(130),
    }).lastInsertRowid;

    const post3 = insertPost.run({
      user_id: elenaId,
      content: 'Made this roasted veggie & tahini harvest bowl in 20 minutes flat. Crispy chickpeas + lemon herb dressing make all the difference.',
      image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=900&q=80',
      created_at: minutesAgoIso(290),
      updated_at: minutesAgoIso(290),
    }).lastInsertRowid;

    const post4 = insertPost.run({
      user_id: danielId,
      content: 'Shipping zero-framework vanilla JS feels weirdly refreshing in 2026. Fast page loads, semantic HTML, native <dialog>, and no bundler headaches.',
      image_url: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=900&q=80',
      created_at: minutesAgoIso(60 * 12),
      updated_at: minutesAgoIso(60 * 12),
    }).lastInsertRowid;

    const post5 = insertPost.run({
      user_id: elenaId,
      content: 'Golden hour by the water after a slow 6km run. Honestly the best reset button after a packed week.',
      image_url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=900&q=80',
      created_at: minutesAgoIso(60 * 24),
      updated_at: minutesAgoIso(60 * 24),
    }).lastInsertRowid;

    const post6 = insertPost.run({
      user_id: mayaId,
      content: 'Quick reminder: you do not need a new lens or a big trip to shoot something honest. Some of my favorite frames were taken five minutes from home.',
      image_url: null,
      created_at: minutesAgoIso(60 * 36),
      updated_at: minutesAgoIso(60 * 36),
    }).lastInsertRowid;

    // Seed likes
    insertLike.run(danielId, post1, minutesAgoIso(40));
    insertLike.run(elenaId, post1, minutesAgoIso(32));
    insertLike.run(mayaId, post2, minutesAgoIso(110));
    insertLike.run(elenaId, post2, minutesAgoIso(95));
    insertLike.run(mayaId, post3, minutesAgoIso(250));
    insertLike.run(danielId, post3, minutesAgoIso(210));
    insertLike.run(mayaId, post4, minutesAgoIso(60 * 10));
    insertLike.run(elenaId, post4, minutesAgoIso(60 * 9));
    insertLike.run(mayaId, post5, minutesAgoIso(60 * 20));
    insertLike.run(danielId, post6, minutesAgoIso(60 * 30));
    insertLike.run(elenaId, post6, minutesAgoIso(60 * 28));

    // Seed comments
    insertComment.run({
      post_id: post1,
      user_id: danielId,
      content: 'The mirror reflection on the lake is unreal. What focal length did you shoot this at?',
      created_at: minutesAgoIso(35),
    });
    insertComment.run({
      post_id: post1,
      user_id: mayaId,
      content: 'Shot on a 24mm at f/8! Glad you like it.',
      created_at: minutesAgoIso(28),
    });
    insertComment.run({
      post_id: post2,
      user_id: elenaId,
      content: 'WAL mode really is magic for small full-stack apps. Also that latte art is solid.',
      created_at: minutesAgoIso(90),
    });
    insertComment.run({
      post_id: post3,
      user_id: mayaId,
      content: 'Need the dressing ratio! Making this for lunch tomorrow.',
      created_at: minutesAgoIso(220),
    });
    insertComment.run({
      post_id: post4,
      user_id: elenaId,
      content: 'Agree completely. Simple stacks are so much easier to maintain and debug.',
      created_at: minutesAgoIso(60 * 8),
    });
    insertComment.run({
      post_id: post5,
      user_id: danielId,
      content: 'Those sky colors are incredible!',
      created_at: minutesAgoIso(60 * 19),
    });
  });

  seedTransaction();
  console.log('[DB] Seeded 3 demo users, 6 posts, comments, likes, and follows.');
}

initializeSchema();
seedIfEmpty();

module.exports = db;
