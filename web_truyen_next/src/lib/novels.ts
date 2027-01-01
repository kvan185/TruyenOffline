import fs from 'fs';
import path from 'path';
import { toSlug } from './slug';

export interface ChapterMeta {
  id: number;
  title_vi: string;
  title_cn: string;
  scene: string;
}

export interface BilingualParagraph {
  cn: string;
  vi: string;
}

export interface ChapterData {
  id: number;
  scene: string;
  title_cn: string;
  title_vi: string;
  paragraphs: BilingualParagraph[];
}

export interface NovelManifestRaw {
  slug?: string;
  novel: string;
  original?: string;
  author?: string;
  description?: string;
  genres?: string[];
  status?: string;
  total_expected?: number;
  chapters: ChapterMeta[];
}

export interface NovelSummary {
  slug: string;
  novel: string;
  original: string;
  author: string;
  description: string;
  genres: string[];
  status: string;
  isCompleted: boolean;
  chapterCount: number;
  totalExpected?: number;
  firstChapterId: number;
  lastChapterId: number;
  accentColor: string;
  cover?: string;
  sourceDir: string;
}

export interface NovelDetail extends NovelSummary {
  chapters: ChapterMeta[];
}

interface ExtraNovelMeta {
  author?: string;
  description: string;
  genres: string[];
  status: string;
  totalExpected?: number;
  accentColor: string;
  cover?: string;
}

const NOVEL_EXTRA_META: Record<string, ExtraNovelMeta> = {
  'dao-quy-di-tien': {
    description:
      'Lý Hỏa Vượng tỉnh dậy giữa hai thế giới đan xen: một bên là bệnh viện tâm thần hiện đại với dây trói trắng toát, một bên là đạo quán cổ quái đầy huyết vụ và luyện đan tà dị. Đâu mới là thực, đâu là ảo? Bản dịch song ngữ Trung–Việt khớp 1-đối-1 từng đoạn, giữ nguyên sắc thái Cổ đại và Hiện đại.',
    genres: ['Kỳ Ảo', 'Huyền Huyễn', 'Tiên Hiệp', 'Kinh Dị'],
    status: 'Đang cập nhật chuẩn v3',
    totalExpected: 1039,
    accentColor: '#9a3412',
    cover: '/covers/dao-quy-di-tien.jpg',
  },
  'tham-hai-du-tan': {
    description:
      'Chu Minh tỉnh dậy giữa màn sương mù trắng xóa vô tận, hóa thân thành Duncan — thuyền trưởng con tàu ma Tàu Mất Tích (Lost Home) trên vùng biển vô biên đầy dị tượng và thần linh cổ xưa. Bản dịch song ngữ Trung–Việt khớp 1-đối-1 từng đoạn.',
    genres: ['Khoa Huyễn', 'Cthulhu', 'Hàng Hải', 'Huyền Huyễn'],
    status: 'Đang cập nhật (Pass 2)',
    totalExpected: 851,
    accentColor: '#0f4c5c',
    cover: '/covers/tham-hai-du-tan.jpg',
  },
  'nhat-the-chi-ton': {
    author: 'Ái Tiềm Thủy Đích Ô Tặc',
    description:
      'Mạnh Kỳ xuyên không vào Thiếu Lâm Tự thời loạn thế, bất ngờ bị cuốn vào Không gian Lục Đạo Luân Hồi đầy kỳ ngộ và sinh tử khảo nghiệm. Từ tiểu hòa thượng mang danh Lôi Đao Cuồng Tăng, hắn từng bước tung hoành chư thiên vạn giới, vấn đỉnh Bỉ Ngạn. Bản dịch song ngữ Trung–Việt khớp 1-đối-1 từng đoạn.',
    genres: ['Tiên Hiệp', 'Võ Hiệp', 'Huyền Huyễn', 'Vô Hạn Lưu'],
    status: 'Đang dịch chuẩn v3',
    totalExpected: 1398,
    accentColor: '#1e3a5f',
    cover: '/covers/nhat-the-chi-ton.jpg',
  },
};

export { toSlug } from './slug';

interface CacheEntry<T> {
  mtimeMs: number;
  data: T;
}

const globalForNovels = globalThis as unknown as {
  __novelIndexCache?: { loadedAt: number; dirs: Map<string, string> };
  __manifestCache?: Map<string, CacheEntry<NovelDetail>>;
  __chapterCache?: Map<string, CacheEntry<ChapterData>>;
};

const manifestCache =
  globalForNovels.__manifestCache ?? new Map<string, CacheEntry<NovelDetail>>();
globalForNovels.__manifestCache = manifestCache;

const chapterCache =
  globalForNovels.__chapterCache ?? new Map<string, CacheEntry<ChapterData>>();
globalForNovels.__chapterCache = chapterCache;

const MAX_CHAPTER_CACHE = 400;
const INDEX_TTL_MS = 30_000;

function readJsonFile<T>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function discoverNovelDirectories(): Map<string, string> {
  const now = Date.now();
  const cached = globalForNovels.__novelIndexCache;
  if (cached && now - cached.loadedAt < INDEX_TTL_MS) {
    return cached.dirs;
  }

  const dirs = new Map<string, string>();
  const cwd = process.cwd();
  const candidateRoots: { base: string; mode: 'direct' | 'web_export' }[] = [
    // 1. Standalone / synced data inside web_truyen_next/data/novels/<slug>/manifest.json
    { base: path.join(cwd, 'data', 'novels'), mode: 'direct' },
    // 2. Monorepo root sibling folders: ../<NovelFolder>/web_export/manifest.json
    { base: path.resolve(cwd, '..'), mode: 'web_export' },
  ];

  for (const { base, mode } of candidateRoots) {
    if (!fs.existsSync(base)) continue;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(base, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;

      const exportDir =
        mode === 'direct'
          ? path.join(base, entry.name)
          : path.join(base, entry.name, 'web_export');

      const manifestPath = path.join(exportDir, 'manifest.json');
      let stat: fs.Stats;
      try {
        stat = fs.statSync(manifestPath);
      } catch {
        continue;
      }

      const cachedDetail = manifestCache.get(manifestPath);
      let slug = '';
      if (cachedDetail && cachedDetail.mtimeMs === stat.mtimeMs) {
        slug = cachedDetail.data.slug;
      } else {
        const manifest = readJsonFile<NovelManifestRaw>(manifestPath);
        if (!manifest || !manifest.novel || !Array.isArray(manifest.chapters)) continue;
        slug = manifest.slug ? toSlug(manifest.slug) : toSlug(manifest.novel);
      }
      if (!slug) continue;

      // Priority: first discovered wins (data/novels overrides parent if synced)
      if (!dirs.has(slug)) {
        dirs.set(slug, exportDir);
      }
    }
  }

  globalForNovels.__novelIndexCache = { loadedAt: now, dirs };
  return dirs;
}

function resolveNovelCover(slug: string, explicitCover?: string): string | undefined {
  if (explicitCover) return explicitCover;
  const coversDir = path.join(process.cwd(), 'public', 'covers');
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    if (fs.existsSync(path.join(coversDir, `${slug}.${ext}`))) {
      return `/covers/${slug}.${ext}`;
    }
  }
  return undefined;
}

function loadNovelDetailFromDir(slug: string, exportDir: string): NovelDetail | null {
  const manifestPath = path.join(exportDir, 'manifest.json');
  let stat: fs.Stats;
  try {
    stat = fs.statSync(manifestPath);
  } catch {
    return null;
  }

  const extra = NOVEL_EXTRA_META[slug];
  const resolvedCover = resolveNovelCover(slug, extra?.cover);

  const cached = manifestCache.get(manifestPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    if (cached.data.cover !== resolvedCover) {
      cached.data = { ...cached.data, cover: resolvedCover };
    }
    return cached.data;
  }

  const raw = readJsonFile<NovelManifestRaw>(manifestPath);
  if (!raw || !raw.novel || !Array.isArray(raw.chapters)) return null;

  const sortedChapters = [...raw.chapters].sort((a, b) => a.id - b.id);
  const chapterCount = sortedChapters.length;
  const totalExpected = raw.total_expected ?? extra?.totalExpected;
  const isCompleted = Boolean(totalExpected && chapterCount >= totalExpected);
  const status = isCompleted
    ? 'Hoàn thành'
    : raw.status || extra?.status || 'Đang cập nhật';

  const detail: NovelDetail = {
    slug,
    novel: raw.novel,
    original: raw.original || '',
    author: raw.author || extra?.author || 'Đang cập nhật',
    description:
      raw.description ||
      extra?.description ||
      `Đọc và nghe truyện song ngữ Trung–Việt "${raw.novel}" với bản dịch căn chỉnh 1-đối-1 từng đoạn.`,
    genres: raw.genres && raw.genres.length > 0 ? raw.genres : extra?.genres || ['Song Ngữ', 'Tiểu Thuyết'],
    status,
    isCompleted,
    chapterCount,
    totalExpected,
    firstChapterId: sortedChapters[0]?.id ?? 1,
    lastChapterId: sortedChapters[sortedChapters.length - 1]?.id ?? 1,
    accentColor: extra?.accentColor || '#8c4a1c',
    cover: resolvedCover,
    sourceDir: exportDir,
    chapters: sortedChapters,
  };

  manifestCache.set(manifestPath, { mtimeMs: stat.mtimeMs, data: detail });
  return detail;
}

export function getAllNovels(): NovelSummary[] {
  const dirs = discoverNovelDirectories();
  const list: NovelSummary[] = [];

  for (const [slug, exportDir] of dirs.entries()) {
    const detail = loadNovelDetailFromDir(slug, exportDir);
    if (detail) {
      const { chapters: _chapters, ...summary } = detail;
      list.push(summary);
    }
  }

  return list.sort((a, b) => b.chapterCount - a.chapterCount);
}

export function getAllGenres(novels?: NovelSummary[]): { slug: string; name: string; count: number }[] {
  const source = novels ?? getAllNovels();
  const map = new Map<string, { slug: string; name: string; count: number }>();
  for (const n of source) {
    for (const g of n.genres) {
      const s = toSlug(g);
      if (!s) continue;
      const existing = map.get(s);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(s, { slug: s, name: g, count: 1 });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
}

export function getNovelBySlug(slug: string): NovelDetail | null {
  const normalized = toSlug(slug);
  const dirs = discoverNovelDirectories();
  const exportDir = dirs.get(normalized);
  if (!exportDir) return null;
  return loadNovelDetailFromDir(normalized, exportDir);
}

export function getChapterData(slug: string, chapterId: number): ChapterData | null {
  if (!Number.isInteger(chapterId) || chapterId < 1) return null;

  const normalized = toSlug(slug);
  const dirs = discoverNovelDirectories();
  const exportDir = dirs.get(normalized);
  if (!exportDir) return null;

  const padded = String(chapterId).padStart(4, '0');
  const candidates = [
    path.join(exportDir, `ch_${padded}.json`),
    path.join(exportDir, `ch_${chapterId}.json`),
  ];

  let targetPath: string | null = null;
  let stat: fs.Stats | null = null;
  for (const p of candidates) {
    try {
      stat = fs.statSync(p);
      targetPath = p;
      break;
    } catch {
      // try next filename format
    }
  }

  if (!targetPath || !stat) return null;

  const cached = chapterCache.get(targetPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.data;
  }

  const data = readJsonFile<ChapterData>(targetPath);
  if (!data || !Array.isArray(data.paragraphs)) return null;

  let paragraphs = data.paragraphs.filter(
    (p) => (p.cn && p.cn.trim().length > 0) || (p.vi && p.vi.trim().length > 0)
  );
  if (paragraphs.length > 0) {
    const first = paragraphs[0];
    const tCn = (data.title_cn || '').trim();
    const tVi = (data.title_vi || '').trim();
    if (
      (tCn && first.cn.trim() === tCn) ||
      (tVi && first.vi.trim() === tVi)
    ) {
      paragraphs = paragraphs.slice(1);
    }
  }
  const normalizedData: ChapterData = { ...data, paragraphs };

  if (chapterCache.size >= MAX_CHAPTER_CACHE) {
    const oldestKey = chapterCache.keys().next().value;
    if (oldestKey) chapterCache.delete(oldestKey);
  }

  chapterCache.set(targetPath, { mtimeMs: stat.mtimeMs, data: normalizedData });
  return normalizedData;
}

export function getAdjacentChapters(
  chapters: ChapterMeta[],
  currentId: number
): { prev: ChapterMeta | null; next: ChapterMeta | null; currentIndex: number } {
  const idx = chapters.findIndex((c) => c.id === currentId);
  if (idx === -1) {
    return { prev: null, next: null, currentIndex: -1 };
  }
  return {
    prev: idx > 0 ? chapters[idx - 1] : null,
    next: idx < chapters.length - 1 ? chapters[idx + 1] : null,
    currentIndex: idx,
  };
}

export function parseChapterParam(raw: string): number | null {
  const match = raw.match(/(\d+)/);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

export interface SearchResult {
  novel: NovelSummary;
  matchedChapters: ChapterMeta[];
}

export function searchNovelsAndChapters(query: string): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const qNorm = toSlug(q).replace(/-/g, ' ');
  const dirs = discoverNovelDirectories();
  const results: SearchResult[] = [];

  for (const [slug, exportDir] of dirs.entries()) {
    const detail = loadNovelDetailFromDir(slug, exportDir);
    if (!detail) continue;

    const novelHaystack = [
      detail.novel,
      detail.original,
      detail.author,
      detail.genres.join(' '),
      toSlug(detail.novel).replace(/-/g, ' '),
      toSlug(detail.author).replace(/-/g, ' '),
    ]
      .join(' ')
      .toLowerCase();

    const novelMatches = novelHaystack.includes(q) || (qNorm.length > 0 && novelHaystack.includes(qNorm));

    const matchedChapters = detail.chapters
      .filter((ch) => {
        const hay = `${ch.id} ${ch.title_vi} ${ch.title_cn} ${toSlug(ch.title_vi).replace(/-/g, ' ')}`.toLowerCase();
        return hay.includes(q) || (qNorm.length > 0 && hay.includes(qNorm));
      })
      .slice(0, 20);

    if (novelMatches || matchedChapters.length > 0) {
      const { chapters: _chapters, ...summary } = detail;
      results.push({ novel: summary, matchedChapters });
    }
  }

  return results;
}
