import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getDb } from './db';

export interface ServerReadingProgress {
  slug: string;
  novelTitle: string;
  originalTitle?: string;
  chapterId: number;
  chapterTitle: string;
  scrollPct: number;
  updatedAt: number;
}

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  isVip: boolean;
  vipUntil: number | null;
  cultivationExp: number;
  totalPaid: number;
  createdAt: number;
}

export const SESSION_COOKIE_NAME = 'tsn_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

let cachedSecret: string | null = null;

function getSessionSecret(): string {
  if (cachedSecret) return cachedSecret;
  if (process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET.length >= 16) {
    cachedSecret = process.env.AUTH_SESSION_SECRET;
    return cachedSecret;
  }

  // Local dev fallback: persist a random secret file in data/private/
  try {
    const privateDir = path.join(process.cwd(), 'data', 'private');
    if (!fs.existsSync(privateDir)) {
      fs.mkdirSync(privateDir, { recursive: true, mode: 0o700 });
    }
    const secretFile = path.join(privateDir, '.session_secret');
    if (fs.existsSync(secretFile)) {
      cachedSecret = fs.readFileSync(secretFile, 'utf8').trim();
      return cachedSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    // Ephemeral fallback if filesystem is read-only and env var was forgotten
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function mapUserRow(row: Record<string, unknown>): PublicUser {
  const rawVip = Number(row.is_vip || 0) === 1;
  const vipUntil = row.vip_until != null ? Number(row.vip_until) : null;
  const isVip = rawVip && (vipUntil === null || vipUntil > Date.now());
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email),
    isVip,
    vipUntil,
    cultivationExp: Number(row.cultivation_exp || 0),
    totalPaid: Number(row.total_paid || 0),
    createdAt: Number(row.created_at),
  };
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!decoded.uid || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function getUserProgressMap(
  userId: string
): Promise<Record<string, ServerReadingProgress>> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT slug, novel_title, original_title, chapter_id, chapter_title, scroll_pct, updated_at
          FROM reading_progress WHERE user_id = ?`,
    args: [userId],
  });

  const map: Record<string, ServerReadingProgress> = {};
  for (const r of res.rows) {
    const slug = String(r.slug);
    map[slug] = {
      slug,
      novelTitle: String(r.novel_title),
      originalTitle: r.original_title ? String(r.original_title) : undefined,
      chapterId: Number(r.chapter_id),
      chapterTitle: String(r.chapter_title),
      scrollPct: Number(r.scroll_pct || 0),
      updatedAt: Number(r.updated_at),
    };
  }
  return map;
}

export async function createUserAccount(
  usernameInput: string,
  emailInput: string,
  password: string
): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const username = usernameInput.trim();
  const email = emailInput.trim().toLowerCase();

  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: 'Username gồm 3–24 ký tự (chữ cái không dấu, số, _, ., -).',
    };
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Vui lòng nhập email hợp lệ.' };
  }
  if (!password || password.length < 4) {
    return { ok: false, error: 'Mật khẩu cần ít nhất 4 ký tự.' };
  }

  const db = await getDb();
  const existing = await db.execute({
    sql: `SELECT username, email FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1`,
    args: [username, email],
  });

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (String(row.username).toLowerCase() === username.toLowerCase()) {
      return { ok: false, error: 'Username này đã tồn tại.' };
    }
    return { ok: false, error: 'Email này đã được đăng ký.' };
  }

  const id = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const createdAt = Date.now();

  await db.execute({
    sql: `INSERT INTO users (id, username, email, password_salt, password_hash, is_vip, vip_until, cultivation_exp, total_paid, created_at)
          VALUES (?, ?, ?, ?, ?, 0, NULL, 0, 0, ?)`,
    args: [id, username, email, salt, hash, createdAt],
  });

  return {
    ok: true,
    user: {
      id,
      username,
      email,
      isVip: false,
      vipUntil: null,
      cultivationExp: 0,
      totalPaid: 0,
      createdAt,
    },
  };
}

export async function authenticateUser(
  identifierInput: string,
  password: string
): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const identifier = identifierInput.trim().toLowerCase();
  if (!identifier || !password) {
    return { ok: false, error: 'Vui lòng nhập email/username và mật khẩu.' };
  }

  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT id, username, email, password_salt, password_hash, is_vip, vip_until, cultivation_exp, total_paid, created_at
          FROM users
          WHERE LOWER(email) = ? OR LOWER(username) = ?
          LIMIT 1`,
    args: [identifier, identifier],
  });

  if (res.rows.length === 0) {
    return { ok: false, error: 'Email/username hoặc mật khẩu chưa đúng.' };
  }

  const row = res.rows[0] as unknown as Record<string, unknown>;
  const valid = verifyPassword(
    password,
    String(row.password_salt),
    String(row.password_hash)
  );
  if (!valid) {
    return { ok: false, error: 'Email/username hoặc mật khẩu chưa đúng.' };
  }

  return { ok: true, user: mapUserRow(row) };
}

export async function findUserById(userId: string): Promise<PublicUser | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT id, username, email, is_vip, vip_until, cultivation_exp, total_paid, created_at FROM users WHERE id = ? LIMIT 1`,
    args: [userId],
  });
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as unknown as Record<string, unknown>);
}

export async function addUserCultivationExp(userId: string, delta: number): Promise<void> {
  if (!delta || delta <= 0) return;
  const db = await getDb();
  await db.execute({
    sql: `UPDATE users SET cultivation_exp = COALESCE(cultivation_exp, 0) + ? WHERE id = ?`,
    args: [Math.floor(delta), userId],
  });
}

export async function upsertUserProgress(
  userId: string,
  item: Omit<ServerReadingProgress, 'updatedAt'>
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.execute({
    sql: `INSERT INTO reading_progress (user_id, slug, novel_title, original_title, chapter_id, chapter_title, scroll_pct, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, slug) DO UPDATE SET
            novel_title = excluded.novel_title,
            original_title = excluded.original_title,
            chapter_id = excluded.chapter_id,
            chapter_title = excluded.chapter_title,
            scroll_pct = excluded.scroll_pct,
            updated_at = excluded.updated_at`,
    args: [
      userId,
      item.slug,
      item.novelTitle,
      item.originalTitle ?? null,
      item.chapterId,
      item.chapterTitle,
      item.scrollPct,
      now,
    ],
  });
}

export async function activateUserVip(
  userId: string,
  durationDays: number | null,
  paidAmount = 29000
): Promise<void> {
  const db = await getDb();
  const bonusExp = Math.max(50, Math.floor(paidAmount / 1000) * 5);

  if (durationDays === null) {
    await db.execute({
      sql: `UPDATE users
            SET is_vip = 1,
                vip_until = NULL,
                total_paid = COALESCE(total_paid, 0) + ?,
                cultivation_exp = COALESCE(cultivation_exp, 0) + ?
            WHERE id = ?`,
      args: [paidAmount, bonusExp, userId],
    });
    return;
  }

  const current = await findUserById(userId);
  const baseTime =
    current?.isVip && current.vipUntil && current.vipUntil > Date.now()
      ? current.vipUntil
      : Date.now();
  const nextUntil = baseTime + durationDays * 24 * 60 * 60 * 1000;

  await db.execute({
    sql: `UPDATE users
          SET is_vip = 1,
              vip_until = ?,
              total_paid = COALESCE(total_paid, 0) + ?,
              cultivation_exp = COALESCE(cultivation_exp, 0) + ?
          WHERE id = ?`,
    args: [nextUntil, paidAmount, bonusExp, userId],
  });
}
