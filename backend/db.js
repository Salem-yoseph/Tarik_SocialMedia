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
      email_verified INTEGER NOT NULL DEFAULT 0,
      verification_token TEXT,
      verification_token_expires TEXT,
      reset_token TEXT,
      reset_token_expires TEXT,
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

  // Safe migrations for existing databases created prior to auth email verification/reset columns
  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  const missingCols = [
    ['email_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['verification_token', 'TEXT'],
    ['verification_token_expires', 'TEXT'],
    ['reset_token', 'TEXT'],
    ['reset_token_expires', 'TEXT'],
  ];
  for (const [col, def] of missingCols) {
    if (!userCols.has(col)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
    }
  }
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
    INSERT INTO users (username, email, password_hash, full_name, bio, avatar_url, email_verified, created_at)
    VALUES (@username, @email, @password_hash, @full_name, @bio, @avatar_url, @email_verified, @created_at)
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
      username: 'selam.bekele',
      email: 'selam@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Selam Bekele',
      bio: 'Ethiopian historian exploring Aksumite inscriptions and ancient trade routes.',
      avatar_url: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=300&q=80',
      email_verified: 1,
      created_at: minutesAgoIso(60 * 24 * 18),
    }).lastInsertRowid;

    const dawitId = insertUser.run({
      username: 'dawit.tadesse',
      email: 'dawit@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Dawit Tadesse',
      bio: 'Architectural photographer documenting Lalibela, Gondar, and Harar Jugol.',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&q=80',
      email_verified: 1,
      created_at: minutesAgoIso(60 * 24 * 14),
    }).lastInsertRowid;

    const meronId = insertUser.run({
      username: 'meron.alemu',
      email: 'meron@tarik.et',
      password_hash: demoPasswordHash,
      full_name: 'Meron Alemu',
      bio: 'Cultural storyteller sharing coffee ceremony traditions, music, and heritage.',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80',
      email_verified: 1,
      created_at: minutesAgoIso(60 * 24 * 10),
    }).lastInsertRowid;

    // Seed social graph
    insertFollow.run(selamId, dawitId, minutesAgoIso(60 * 24 * 9));
    insertFollow.run(selamId, meronId, minutesAgoIso(60 * 24 * 8));
    insertFollow.run(dawitId, selamId, minutesAgoIso(60 * 24 * 7));
    insertFollow.run(meronId, selamId, minutesAgoIso(60 * 24 * 6));
    insertFollow.run(meronId, dawitId, minutesAgoIso(60 * 24 * 5));

    // Seed 6 authentic Ethiopian heritage & history posts with verified HTTP 200 URLs
    const post1 = insertPost.run({
      user_id: selamId,
      content: 'The Obelisks of Aksum stand as soaring monuments carved from single blocks of granite more than 1,700 years ago. Their false-door motifs and carved multistory windows preserve the architectural brilliance of the ancient Aksumite Kingdom and its Red Sea trade links.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/6/69/Rome_Stele.jpg',
      created_at: minutesAgoIso(45),
      updated_at: minutesAgoIso(45),
    }).lastInsertRowid;

    const post2 = insertPost.run({
      user_id: dawitId,
      content: 'Standing beside the Rock-Hewn Churches of Lalibela at sunrise is unforgettable. Hewn straight downward from living volcanic tuff in the 12th and 13th centuries, connected by narrow trenches and sunlit courtyards, they remain living sanctuaries of devotion and engineering.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/5/5e/Bet_Giyorgis_church_Lalibela_01.jpg',
      created_at: minutesAgoIso(130),
      updated_at: minutesAgoIso(130),
    }).lastInsertRowid;

    const post3 = insertPost.run({
      user_id: meronId,
      content: 'Legend traces the origin of Ethiopian coffee to Kaffa, where every gathering still begins with the Jebena ceremony. Green beans are washed, roasted over charcoal, steeped in a clay jebena, and poured across three unhurried rounds — abol, tona, and baraka.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/7/72/Coffee_ceremony_of_Ethiopia_and_Eritrea_4.jpg',
      created_at: minutesAgoIso(290),
      updated_at: minutesAgoIso(290),
    }).lastInsertRowid;

    const post4 = insertPost.run({
      user_id: dawitId,
      content: 'Inside Fasil Ghebbi in Gondar, basalt stone castles, arched bridges, and royal pavilions rise from the highlands. Founded in the 17th century by Emperor Fasilides, the Royal Enclosure blends Ethiopian, Nubian, and international masonry into a remarkable capital.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Fasilides_Palace_01.jpg',
      created_at: minutesAgoIso(60 * 12),
      updated_at: minutesAgoIso(60 * 12),
    }).lastInsertRowid;

    const post5 = insertPost.run({
      user_id: selamId,
      content: 'Walking along the fortified walls of Harar Jugol feels like stepping through centuries of living heritage. Built in the 16th century with five historic gates, its winding ochre alleys shelter centuries-old mosques, vibrant markets, and celebrated Harari basketwork.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/8/8c/Street_Scene_outside_Walls_of_Old_City_%28Jugal%29_-_Harar_-_Ethiopia_%288749426763%29.jpg',
      created_at: minutesAgoIso(60 * 24),
      updated_at: minutesAgoIso(60 * 24),
    }).lastInsertRowid;

    const post6 = insertPost.run({
      user_id: meronId,
      content: 'Above the clouds in the Simien Mountains, dramatic escarpments overlook valleys carved over millions of years. Home to the gelada, walia ibex, and Ethiopian wolf, these highlands have shaped songs, folklore, and mountain resilience for generations.',
      image_url: 'https://upload.wikimedia.org/wikipedia/commons/c/c7/Simien_Mountains_National_Park_13.jpg',
      created_at: minutesAgoIso(60 * 36),
      updated_at: minutesAgoIso(60 * 36),
    }).lastInsertRowid;

    // Seed likes
    insertLike.run(dawitId, post1, minutesAgoIso(40));
    insertLike.run(meronId, post1, minutesAgoIso(32));
    insertLike.run(selamId, post2, minutesAgoIso(110));
    insertLike.run(meronId, post2, minutesAgoIso(95));
    insertLike.run(selamId, post3, minutesAgoIso(250));
    insertLike.run(dawitId, post3, minutesAgoIso(210));
    insertLike.run(selamId, post4, minutesAgoIso(60 * 10));
    insertLike.run(meronId, post4, minutesAgoIso(60 * 9));
    insertLike.run(dawitId, post5, minutesAgoIso(60 * 20));
    insertLike.run(selamId, post6, minutesAgoIso(60 * 30));
    insertLike.run(dawitId, post6, minutesAgoIso(60 * 28));

    // Seed comments
    insertComment.run({
      post_id: post1,
      user_id: dawitId,
      content: 'The precision of those carved stone windows on the Great Stele still leaves architects amazed today.',
      created_at: minutesAgoIso(35),
    });
    insertComment.run({
      post_id: post1,
      user_id: selamId,
      content: 'Agreed! Studying the trilingual Ezana Stone alongside the stelae shows how multilingual Aksum truly was.',
      created_at: minutesAgoIso(28),
    });
    insertComment.run({
      post_id: post2,
      user_id: meronId,
      content: 'Hearing the morning chant echo through the rock corridors of Bet Giyorgis is pure peace.',
      created_at: minutesAgoIso(90),
    });
    insertComment.run({
      post_id: post3,
      user_id: selamId,
      content: 'Freshly roasted aroma + frankincense brings every neighborhood together like nothing else.',
      created_at: minutesAgoIso(220),
    });
    insertComment.run({
      post_id: post4,
      user_id: meronId,
      content: 'Fasil Ghebbi during Timket celebrations is one of the most memorable sights in Gondar.',
      created_at: minutesAgoIso(60 * 8),
    });
    insertComment.run({
      post_id: post5,
      user_id: dawitId,
      content: 'The warmth and craftsmanship of traditional Harari homes inside the Jugol walls are extraordinary.',
      created_at: minutesAgoIso(60 * 19),
    });
    insertComment.run({
      post_id: post6,
      user_id: selamId,
      content: 'Watching sunrise break across Ras Dashen and the escarpments never gets old.',
      created_at: minutesAgoIso(60 * 25),
    });
  });

  seedTransaction();
  console.log('[DB] Seeded 3 demo users, 6 Ethiopian heritage posts, comments, likes, and follows.');
}

initializeSchema();
seedIfEmpty();

module.exports = db;
