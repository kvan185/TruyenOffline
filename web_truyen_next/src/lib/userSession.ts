import { ReadingProgressItem, mergeServerProgress } from './readingProgress';

export interface ReaderUser {
  id: string;
  username: string;
  email: string;
  isVip?: boolean;
  vipUntil?: number | null;
  cultivationExp?: number;
  totalPaid?: number;
  createdAt: number;
}

const CACHED_USER_KEY = 'to_cached_user_v2';
const REMEMBERED_IDENTIFIER_KEY = 'to_remembered_login_v1';

export function getCachedUser(): ReaderUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ReaderUser;
  } catch {
    return null;
  }
}

let inflightMe: Promise<ReaderUser | null> | null = null;
let lastMeFetchedAt = 0;

function setCachedUser(user: ReaderUser | null) {
  lastMeFetchedAt = Date.now();
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('reader-auth-changed'));
}

export function getRememberedIdentifier(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(REMEMBERED_IDENTIFIER_KEY) || '';
  } catch {
    return '';
  }
}

export function setRememberedIdentifier(identifier: string, remember: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (remember && identifier.trim()) {
      localStorage.setItem(REMEMBERED_IDENTIFIER_KEY, identifier.trim());
    } else {
      localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
    }
  } catch {
    // ignore
  }
}

export async function fetchCurrentUser(force = false): Promise<ReaderUser | null> {
  if (!force && Date.now() - lastMeFetchedAt < 60_000) {
    return getCachedUser();
  }
  if (inflightMe) return inflightMe;
  inflightMe = (async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) return getCachedUser();
      const data = (await res.json()) as {
        ok?: boolean;
        user?: ReaderUser | null;
        progress?: Record<string, ReadingProgressItem>;
      };
      const user = data.user || null;
      setCachedUser(user);
      if (user && data.progress) {
        mergeServerProgress(data.progress);
      }
      return user;
    } catch {
      return getCachedUser();
    } finally {
      inflightMe = null;
    }
  })();
  return inflightMe;
}

export async function registerAccount(
  username: string,
  email: string,
  password: string
): Promise<{ ok: true; user: ReaderUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: ReaderUser;
      progress?: Record<string, ReadingProgressItem>;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'Đăng ký thất bại.' };
    }
    setRememberedIdentifier(data.user.username, true);
    setCachedUser(data.user);
    if (data.progress) mergeServerProgress(data.progress);
    window.dispatchEvent(new CustomEvent('reader-just-logged-in', { detail: data.user }));
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Không thể kết nối máy chủ.' };
  }
}

export async function loginAccount(
  identifier: string,
  password: string,
  remember = true
): Promise<{ ok: true; user: ReaderUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, remember }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: ReaderUser;
      progress?: Record<string, ReadingProgressItem>;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error || 'Đăng nhập thất bại.' };
    }
    setRememberedIdentifier(identifier, remember);
    setCachedUser(data.user);
    if (data.progress) mergeServerProgress(data.progress);
    window.dispatchEvent(new CustomEvent('reader-just-logged-in', { detail: data.user }));
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Không thể kết nối máy chủ.' };
  }
}

export async function logoutAccount(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  setCachedUser(null);
}
