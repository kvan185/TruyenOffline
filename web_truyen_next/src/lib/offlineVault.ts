import type { ChapterData, ChapterMeta } from './novels';

export interface CachedNovelMeta {
  slug: string;
  novel: string;
  original: string;
  author: string;
  chapterCount: number;
  totalExpected?: number;
  accentColor?: string;
  cover?: string;
  updatedAt: number;
}

interface StoredChapterRecord {
  key: string; // `${slug}:${id}`
  slug: string;
  id: number;
  chapter: ChapterData;
  bytes: number;
  savedAt: number;
}

interface StoredTocRecord {
  slug: string;
  chapters: ChapterMeta[];
  savedAt: number;
}

interface StoredDictRecord {
  key: string;
  value: unknown;
  savedAt: number;
}

export interface NovelCacheStats {
  slug: string;
  cachedCount: number;
  totalBytes: number;
  meta?: CachedNovelMeta;
}

export interface BatchDownloadProgress {
  downloaded: number;
  total: number;
  currentChapterId: number;
  done?: boolean;
  stopReason?: string;
}

const DB_NAME = 'truyen_songngu_vault_v1';
const DB_VERSION = 1;
const STORE_CHAPTERS = 'chapters';
const STORE_TOCS = 'tocs';
const STORE_NOVELS = 'novels';
const STORE_DICT = 'dict';
const MAX_DICT_ENTRIES = 500;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
          const chStore = db.createObjectStore(STORE_CHAPTERS, { keyPath: 'key' });
          chStore.createIndex('by_slug', 'slug', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_TOCS)) {
          db.createObjectStore(STORE_TOCS, { keyPath: 'slug' });
        }
        if (!db.objectStoreNames.contains(STORE_NOVELS)) {
          db.createObjectStore(STORE_NOVELS, { keyPath: 'slug' });
        }
        if (!db.objectStoreNames.contains(STORE_DICT)) {
          const dStore = db.createObjectStore(STORE_DICT, { keyPath: 'key' });
          dStore.createIndex('by_savedAt', 'savedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function estimateBytes(obj: unknown): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return JSON.stringify(obj).length * 2;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function dispatchVaultChanged(slug?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('offline-vault-changed', { detail: { slug } }));
}

export async function saveNovelMetaToVault(meta: Omit<CachedNovelMeta, 'updatedAt'>): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NOVELS, 'readwrite');
      tx.objectStore(STORE_NOVELS).put({ ...meta, updatedAt: Date.now() } satisfies CachedNovelMeta);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getNovelMetaFromVault(slug: string): Promise<CachedNovelMeta | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NOVELS, 'readonly');
      const req = tx.objectStore(STORE_NOVELS).get(slug);
      req.onsuccess = () => resolve((req.result as CachedNovelMeta | undefined) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveTocToVault(slug: string, chapters: ChapterMeta[]): Promise<void> {
  if (!chapters.length) return;
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TOCS, 'readwrite');
      tx.objectStore(STORE_TOCS).put({
        slug,
        chapters,
        savedAt: Date.now(),
      } satisfies StoredTocRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getTocFromVault(slug: string): Promise<ChapterMeta[] | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TOCS, 'readonly');
      const req = tx.objectStore(STORE_TOCS).get(slug);
      req.onsuccess = () => {
        const rec = req.result as StoredTocRecord | undefined;
        resolve(rec?.chapters || null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveChapterToVault(slug: string, chapter: ChapterData): Promise<void> {
  if (!chapter || !chapter.paragraphs || chapter.paragraphs.length === 0) return;
  const db = await openVaultDb();
  if (!db) return;
  const record: StoredChapterRecord = {
    key: `${slug}:${chapter.id}`,
    slug,
    id: chapter.id,
    chapter,
    bytes: estimateBytes(chapter),
    savedAt: Date.now(),
  };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readwrite');
      tx.objectStore(STORE_CHAPTERS).put(record);
      tx.oncomplete = () => {
        dispatchVaultChanged(slug);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveChaptersBatchToVault(
  slug: string,
  chapters: ChapterData[]
): Promise<number> {
  const valid = chapters.filter((c) => c && Array.isArray(c.paragraphs) && c.paragraphs.length > 0);
  if (!valid.length) return 0;
  const db = await openVaultDb();
  if (!db) return 0;
  const now = Date.now();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHAPTERS);
      for (const ch of valid) {
        const rec: StoredChapterRecord = {
          key: `${slug}:${ch.id}`,
          slug,
          id: ch.id,
          chapter: ch,
          bytes: estimateBytes(ch),
          savedAt: now,
        };
        store.put(rec);
      }
      tx.oncomplete = () => {
        dispatchVaultChanged(slug);
        resolve(valid.length);
      };
      tx.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function getChapterFromVault(
  slug: string,
  chapterId: number
): Promise<ChapterData | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readonly');
      const req = tx.objectStore(STORE_CHAPTERS).get(`${slug}:${chapterId}`);
      req.onsuccess = () => {
        const rec = req.result as StoredChapterRecord | undefined;
        resolve(rec?.chapter || null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedChapterIds(slug: string): Promise<Set<number>> {
  const db = await openVaultDb();
  const out = new Set<number>();
  if (!db) return out;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readonly');
      const idx = tx.objectStore(STORE_CHAPTERS).index('by_slug');
      const req = idx.openCursor(IDBKeyRange.only(slug));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const rec = cursor.value as StoredChapterRecord;
          out.add(rec.id);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

export async function getAllVaultStats(): Promise<{
  bySlug: Record<string, NovelCacheStats>;
  totalChapters: number;
  totalBytes: number;
}> {
  const db = await openVaultDb();
  const bySlug: Record<string, NovelCacheStats> = {};
  let totalChapters = 0;
  let totalBytes = 0;
  if (!db) return { bySlug, totalChapters, totalBytes };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CHAPTERS, STORE_NOVELS], 'readonly');
      const chStore = tx.objectStore(STORE_CHAPTERS);
      const nStore = tx.objectStore(STORE_NOVELS);

      const metaMap = new Map<string, CachedNovelMeta>();
      const nReq = nStore.getAll();
      nReq.onsuccess = () => {
        const list = (nReq.result as CachedNovelMeta[]) || [];
        for (const m of list) metaMap.set(m.slug, m);
      };

      const chCursor = chStore.openCursor();
      chCursor.onsuccess = () => {
        const cursor = chCursor.result;
        if (cursor) {
          const rec = cursor.value as StoredChapterRecord;
          const b = Number(rec.bytes) || 0;
          totalChapters += 1;
          totalBytes += b;
          if (!bySlug[rec.slug]) {
            bySlug[rec.slug] = {
              slug: rec.slug,
              cachedCount: 0,
              totalBytes: 0,
            };
          }
          bySlug[rec.slug].cachedCount += 1;
          bySlug[rec.slug].totalBytes += b;
          cursor.continue();
        }
      };

      tx.oncomplete = () => {
        for (const [slug, stat] of Object.entries(bySlug)) {
          stat.meta = metaMap.get(slug);
        }
        resolve({ bySlug, totalChapters, totalBytes });
      };
      tx.onerror = () => resolve({ bySlug, totalChapters, totalBytes });
    } catch {
      resolve({ bySlug, totalChapters, totalBytes });
    }
  });
}

export async function deleteNovelFromVault(slug: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CHAPTERS, STORE_TOCS, STORE_NOVELS], 'readwrite');
      const chIdx = tx.objectStore(STORE_CHAPTERS).index('by_slug');
      const req = chIdx.openCursor(IDBKeyRange.only(slug));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
      tx.objectStore(STORE_TOCS).delete(slug);
      tx.objectStore(STORE_NOVELS).delete(slug);
      tx.oncomplete = () => {
        dispatchVaultChanged(slug);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearEntireVault(): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(
        [STORE_CHAPTERS, STORE_TOCS, STORE_NOVELS, STORE_DICT],
        'readwrite'
      );
      tx.objectStore(STORE_CHAPTERS).clear();
      tx.objectStore(STORE_TOCS).clear();
      tx.objectStore(STORE_NOVELS).clear();
      tx.objectStore(STORE_DICT).clear();
      tx.oncomplete = () => {
        dispatchVaultChanged();
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getDictFromVault<T>(key: string): Promise<T | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DICT, 'readonly');
      const req = tx.objectStore(STORE_DICT).get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredDictRecord | undefined;
        resolve(rec ? (rec.value as T) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDictToVault(key: string, value: unknown): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DICT, 'readwrite');
      const store = tx.objectStore(STORE_DICT);
      store.put({ key, value, savedAt: Date.now() } satisfies StoredDictRecord);

      // Keep dictionary cache bounded for low-RAM/low-storage devices
      const countReq = store.count();
      countReq.onsuccess = () => {
        const over = (countReq.result || 0) - MAX_DICT_ENTRIES;
        if (over > 20) {
          let removed = 0;
          const cursorReq = store.index('by_savedAt').openCursor();
          cursorReq.onsuccess = () => {
            const c = cursorReq.result;
            if (c && removed < over) {
              c.delete();
              removed += 1;
              c.continue();
            }
          };
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Batch-download missing chapters using /api/novels/[slug]/batch (20 chapters per request).
 * Fully respects server Tín Đạo cultivation limits and anti-scraping rate limits.
 */
export async function downloadChapterBatchToVault(params: {
  slug: string;
  novelMeta: Omit<CachedNovelMeta, 'updatedAt'>;
  chapters: ChapterMeta[];
  startFromId: number;
  count: number;
  signal?: AbortSignal;
  onProgress?: (p: BatchDownloadProgress) => void;
}): Promise<{ downloaded: number; stopReason: string }> {
  const { slug, novelMeta, chapters, startFromId, count, signal, onProgress } = params;

  await saveNovelMetaToVault(novelMeta);
  await saveTocToVault(slug, chapters);

  const alreadyCached = await getCachedChapterIds(slug);
  const missingIds: number[] = [];
  for (let i = 0; i < chapters.length && missingIds.length < count; i += 1) {
    const cid = chapters[i].id;
    if (cid >= startFromId && !alreadyCached.has(cid)) {
      missingIds.push(cid);
    }
  }

  if (missingIds.length === 0) {
    const msg = 'Các chương này đã có sẵn trong Kho Offline!';
    onProgress?.({
      downloaded: 0,
      total: 0,
      currentChapterId: startFromId,
      done: true,
      stopReason: msg,
    });
    return { downloaded: 0, stopReason: msg };
  }

  const totalTarget = missingIds.length;
  let savedTotal = 0;
  let cursorIdx = 0;
  let stopReason = '';

  while (cursorIdx < totalTarget) {
    if (signal?.aborted) {
      stopReason = 'Đã dừng tải theo yêu cầu.';
      break;
    }

    const batchFrom = missingIds[cursorIdx];
    const batchSize = Math.min(20, totalTarget - cursorIdx);
    onProgress?.({
      downloaded: savedTotal,
      total: totalTarget,
      currentChapterId: batchFrom,
    });

    try {
      const res = await fetch(
        `/api/novels/${encodeURIComponent(slug)}/batch?from=${batchFrom}&count=${batchSize}`,
        { signal }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        chapters?: ChapterData[];
        lockedCount?: number;
        realmTitle?: string | null;
        maxAllowedChapter?: number | null;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        stopReason = data.error || `Lỗi máy chủ (HTTP ${res.status})`;
        break;
      }

      const fetched = Array.isArray(data.chapters) ? data.chapters : [];
      if (fetched.length > 0) {
        await saveChaptersBatchToVault(slug, fetched);
        savedTotal += fetched.length;
        const lastId = fetched[fetched.length - 1].id;
        while (cursorIdx < totalTarget && missingIds[cursorIdx] <= lastId) {
          cursorIdx += 1;
        }
      } else {
        if ((data.lockedCount || 0) > 0) {
          stopReason = `Đã đạt giới hạn mở khóa cảnh giới (${data.realmTitle || 'hiện tại'}${
            data.maxAllowedChapter ? `, tối đa ${data.maxAllowedChapter} ch.` : ''
          }).`;
        } else {
          stopReason = 'Không còn chương mới để tải.';
        }
        break;
      }

      if ((data.lockedCount || 0) > 0) {
        stopReason = `Đã tải tới giới hạn cảnh giới hiện tại (${savedTotal} chương).`;
        break;
      }
    } catch (err) {
      if (signal?.aborted) {
        stopReason = 'Đã dừng tải theo yêu cầu.';
      } else {
        stopReason = err instanceof Error ? err.message : 'Mất kết nối mạng.';
      }
      break;
    }
  }

  onProgress?.({
    downloaded: savedTotal,
    total: totalTarget,
    currentChapterId: missingIds[Math.min(cursorIdx, totalTarget - 1)] || startFromId,
    done: true,
    stopReason,
  });

  return { downloaded: savedTotal, stopReason };
}
