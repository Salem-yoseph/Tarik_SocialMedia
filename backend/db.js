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
    const selamId = insertUser.run({
      username: 'selam.tesfaye',
      email: 'selam@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Selam Tesfaye',
      bio: 'Ethiopian historian & archivist documenting Aksumite monuments, oral traditions, and highland landscapes.',
      avatar_url: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 18),
    }).lastInsertRowid;

    const dawitId = insertUser.run({
      username: 'dawit.bekele',
      email: 'dawit@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Dawit Bekele',
      bio: 'Cultural photographer & storyteller exploring rock-hewn churches, traditional coffee ceremonies, and ancient trade routes.',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 14),
    }).lastInsertRowid;

    const hanaId = insertUser.run({
      username: 'hana.girma',
      email: 'hana@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Hana Girma',
      bio: 'Heritage writer & culinary researcher preserving family recipes, Ge’ez proverbs, and stories from Addis Ababa to Harar.',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80',
      created_at: minutesAgoIso(60 * 24 * 10),
    }).lastInsertRowid;

    // Seed social graph
    insertFollow.run(selamId, dawitId, minutesAgoIso(60 * 24 * 9));
    insertFollow.run(selamId, hanaId, minutesAgoIso(60 * 24 * 8));
    insertFollow.run(dawitId, selamId, minutesAgoIso(60 * 24 * 7));
    insertFollow.run(hanaId, selamId, minutesAgoIso(60 * 24 * 6));
    insertFollow.run(hanaId, dawitId, minutesAgoIso(60 * 24 * 5));

    // Seed 6 realistic Ethiopian heritage & history posts with verified HTTP 200 Unsplash URLs
    const post1 = insertPost.run({
      user_id: selamId,
      content: 'Mist rising across the highlands at dawn reminds me why travelers for centuries called Ethiopia the roof of Africa. Every valley along the historic northern route holds generations of living memory.',
      image_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=900&q=80',
      created_at: minutesAgoIso(45),
      updated_at: minutesAgoIso(45),
    }).lastInsertRowid;

    const post2 = insertPost.run({
      user_id: dawitId,
      content: 'A buna ceremony is never just coffee — it is how elders pass down history, settle disagreements, and welcome neighbors through abol, tona, and baraka. What is your favorite family coffee memory?',
      image_url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=900&q=80',
      created_at: minutesAgoIso(130),
      updated_at: minutesAgoIso(130),
    }).lastInsertRowid;

    const post3 = insertPost.run({
      user_id: hanaId,
      content: 'Reflecting on the timeless artistry of highland stonework and woven cotton shawls. Preserving local craftsmanship means keeping the stories of the makers alive for the next generation.',
      image_url: 'https://images.unsplash.com/photo-1523805009345-7448845a9e53?w=900&q=80',
      created_at: minutesAgoIso(290),
      updated_at: minutesAgoIso(290),
    }).lastInsertRowid;

    const post4 = insertPost.run({
      user_id: dawitId,
      content: 'Long journeys across historic caravan trails — from the ancient walls of Harar Jugol to the obelisks of Aksum — show how deeply connected Ethiopia has always been to the wider world.',
      image_url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=900&q=80',
      created_at: minutesAgoIso(60 * 12),
      updated_at: minutesAgoIso(60 * 12),
    }).lastInsertRowid;

    const post5 = insertPost.run({
      user_id: hanaId,
      content: 'Golden hour over the Rift Valley horizon. So many ancient lakes, languages, and musical traditions meet along this stretch of land.',
      image_url: 'https://images.unsplash.com/photo-1516026672322-bc52d61a55d5?w=900&q=80',
      created_at: minutesAgoIso(60 * 24),
      updated_at: minutesAgoIso(60 * 24),
    }).lastInsertRowid;

    const post6 = insertPost.run({
      user_id: selamId,
      content: 'History lives in the voices of grandparents, old photographs tucked inside family books, and handwritten letters. Share one story from your hometown or heritage on Tarik today.',
      image_url: null,
      created_at: minutesAgoIso(60 * 36),
      updated_at: minutesAgoIso(60 * 36),
    }).lastInsertRowid;

    // Seed likes
    insertLike.run(dawitId, post1, minutesAgoIso(40));
    insertLike.run(hanaId, post1, minutesAgoIso(32));
    insertLike.run(selamId, post2, minutesAgoIso(110));
    insertLike.run(hanaId, post2, minutesAgoIso(95));
    insertLike.run(selamId, post3, minutesAgoIso(250));
    insertLike.run(dawitId, post3, minutesAgoIso(210));
    insertLike.run(selamId, post4, minutesAgoIso(60 * 10));
    insertLike.run(hanaId, post4, minutesAgoIso(60 * 9));
    insertLike.run(selamId, post5, minutesAgoIso(60 * 20));
    insertLike.run(dawitId, post6, minutesAgoIso(60 * 30));
    insertLike.run(hanaId, post6, minutesAgoIso(60 * 28));

    // Seed comments
    insertComment.run({
      post_id: post1,
      user_id: dawitId,
      content: 'That morning mist really captures the northern highlands. What a timeless frame!',
      created_at: minutesAgoIso(35),
    });
    insertComment.run({
      post_id: post1,
      user_id: selamId,
      content: 'Thank you, Dawit! The quiet before sunrise is always my favorite moment to write.',
      created_at: minutesAgoIso(28),
    });
    insertComment.run({
      post_id: post2,
      user_id: hanaId,
      content: 'Every Sunday at my grandmother’s house starts with freshly roasted buna and popcorn.',
      created_at: minutesAgoIso(90),
    });
    insertComment.run({
      post_id: post3,
      user_id: selamId,
      content: 'Well said — documenting the artisans alongside their work is just as important as the artifacts.',
      created_at: minutesAgoIso(220),
    });
    insertComment.run({
      post_id: post4,
      user_id: hanaId,
      content: 'Harar Jugol’s alleyway stories could fill a whole library. Would love to read more about that trip!',
      created_at: minutesAgoIso(60 * 8),
    });
    insertComment.run({
      post_id: post5,
      user_id: dawitId,
      content: 'The colors across the Rift Valley right before dusk are unforgettable.',
      created_at: minutesAgoIso(60 * 19),
    });
  });

  seedTransaction();
  console.log('[DB] Seeded 3 demo users, 6 heritage posts, comments, likes, and follows.');
}

initializeSchema();
seedIfEmpty();

module.exports = db;
