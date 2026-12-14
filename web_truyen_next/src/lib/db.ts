import { Client, createClient } from '@libsql/client';
import fs from 'fs';
import path from 'path';

const SCHEMA_VERSION = 3;

const globalForDb = globalThis as unknown as {
  __libsqlClient?: Client;
  __libsqlInitPromise?: Promise<void>;
  __libsqlSchemaVersion?: number;
};

function createDbClient(): Client {
  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (remoteUrl) {
    return createClient({
      url: remoteUrl,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
    });
  }

  // Local development fallback: 1 single SQLite file inside data/private/app.db
  const privateDir = path.join(process.cwd(), 'data', 'private');
  if (!fs.existsSync(privateDir)) {
    fs.mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  }
  const dbPath = path.join(privateDir, 'app.db');
  return createClient({
    url: `file:${dbPath}`,
  });
}

async function initSchema(client: Client): Promise<void> {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        is_vip INTEGER NOT NULL DEFAULT 0,
        vip_until INTEGER,
        cultivation_exp INTEGER NOT NULL DEFAULT 0,
        aptitude TEXT NOT NULL DEFAULT 'dinh',
        total_paid INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS reading_progress (
        user_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        novel_title TEXT NOT NULL,
        original_title TEXT,
        chapter_id INTEGER NOT NULL,
        chapter_title TEXT NOT NULL,
        scroll_pct REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, slug)
      )`,
      `CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        chapter_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        is_vip INTEGER NOT NULL DEFAULT 0,
        kind TEXT NOT NULL DEFAULT 'comment',
        content TEXT NOT NULL,
        likes INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_comments_target
        ON comments (slug, chapter_id, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS payment_orders (
        id TEXT PRIMARY KEY,
        order_code TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        plan_code TEXT NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        note TEXT,
        created_at INTEGER NOT NULL,
        paid_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_orders_user
        ON payment_orders (user_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_orders_status
        ON payment_orders (status, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS novel_rank_limits (
        slug TEXT PRIMARY KEY,
        total_chapters INTEGER NOT NULL,
        rank_limits_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_read_chapters (
        user_id TEXT NOT NULL,
        slug TEXT NOT NULL,
        chapter_id INTEGER NOT NULL,
        read_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, slug, chapter_id)
      )`,
    ],
    'write'
  );

  // Safe migrations for existing app.db / Turso tables created earlier
  const alterStatements = [
    `ALTER TABLE users ADD COLUMN cultivation_exp INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN aptitude TEXT NOT NULL DEFAULT 'dinh'`,
    `ALTER TABLE users ADD COLUMN total_paid INTEGER NOT NULL DEFAULT 0`,
  ];
  for (const sql of alterStatements) {
    try {
      await client.execute(sql);
    } catch {
      // Column already exists
    }
  }
}

export async function getDb(): Promise<Client> {
  if (!globalForDb.__libsqlClient) {
    globalForDb.__libsqlClient = createDbClient();
  }
  if (!globalForDb.__libsqlInitPromise || globalForDb.__libsqlSchemaVersion !== SCHEMA_VERSION) {
    globalForDb.__libsqlSchemaVersion = SCHEMA_VERSION;
    globalForDb.__libsqlInitPromise = initSchema(globalForDb.__libsqlClient).catch((err) => {
      globalForDb.__libsqlInitPromise = undefined;
      globalForDb.__libsqlSchemaVersion = undefined;
      throw err;
    });
  }
  await globalForDb.__libsqlInitPromise;
  return globalForDb.__libsqlClient;
}
