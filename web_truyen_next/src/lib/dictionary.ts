import fs from 'fs';
import path from 'path';

export interface WordEntry {
  word: string;
  traditional?: string;
  pinyin: string;
  hanviet: string;
  meaning: string;
}

export interface CharBreakdown {
  char: string;
  hanviet: string;
  pinyin?: string;
  meaning?: string;
}

export interface DictLookupResult {
  query: string;
  matchedWord: string;
  matchStart: number;
  matchLength: number;
  entry: WordEntry | null;
  chars: CharBreakdown[];
}

interface RawHanVietFile {
  words?: Array<{
    word?: string;
    traditional?: string;
    pinyin?: string;
    hanviet?: string;
    meaning?: string;
  }>;
}

interface LoadedDictionary {
  words: Map<string, WordEntry>;
  chars: Map<string, string>;
  maxWordLen: number;
}

const globalForDict = globalThis as unknown as {
  __hanVietDict?: LoadedDictionary;
};

const CJK_CHAR_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

function resolveDictDir(): string | null {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, 'data', 'dict'),
    path.resolve(cwd, '..', 'kho_tu_dien_han_viet'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

function loadDictionary(): LoadedDictionary {
  if (globalForDict.__hanVietDict) {
    return globalForDict.__hanVietDict;
  }

  const words = new Map<string, WordEntry>();
  const chars = new Map<string, string>();
  let maxWordLen = 1;

  const dir = resolveDictDir();
  if (dir) {
    // 1. Load fallback full_char_dict.json first
    const fullCharPath = path.join(dir, 'full_char_dict.json');
    if (fs.existsSync(fullCharPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(fullCharPath, 'utf8')) as Record<string, string>;
        for (const [k, v] of Object.entries(raw)) {
          if (k && typeof v === 'string') chars.set(k, v);
        }
      } catch {
        // ignore parse error
      }
    }

    // 2. Overlay unihan_hanviet.json (cleaner standard Sino-Vietnamese readings)
    const unihanPath = path.join(dir, 'unihan_hanviet.json');
    if (fs.existsSync(unihanPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(unihanPath, 'utf8')) as Record<string, string>;
        for (const [k, v] of Object.entries(raw)) {
          if (k && typeof v === 'string') chars.set(k, v);
        }
      } catch {
        // ignore parse error
      }
    }

    // 3. Load compound words + pinyin + meanings from hanviet.json
    const hanvietPath = path.join(dir, 'hanviet.json');
    if (fs.existsSync(hanvietPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(hanvietPath, 'utf8')) as RawHanVietFile;
        const list = Array.isArray(raw.words) ? raw.words : [];
        for (const item of list) {
          if (!item.word) continue;
          const entry: WordEntry = {
            word: item.word,
            traditional: item.traditional && item.traditional !== item.word ? item.traditional : undefined,
            pinyin: (item.pinyin || '').trim(),
            hanviet: (item.hanviet || '').trim(),
            meaning: (item.meaning || '').trim(),
          };

          if (!words.has(entry.word)) {
            words.set(entry.word, entry);
          }
          if (entry.traditional && !words.has(entry.traditional)) {
            words.set(entry.traditional, entry);
          }
          const len = Array.from(entry.word).length;
          if (len > maxWordLen && len <= 8) {
            maxWordLen = len;
          }
        }
      } catch {
        // ignore parse error
      }
    }
  }

  const loaded: LoadedDictionary = { words, chars, maxWordLen };
  // Fix known upstream Sino-Vietnamese typos in raw char tables
  if (chars.get('年') === 'nên') {
    chars.set('年', 'niên');
  }
  globalForDict.__hanVietDict = loaded;
  return loaded;
}

const CHAR_HANVIET_OVERRIDES: Record<string, string> = {
  '年': 'niên',
};

function buildCharBreakdown(segment: string, dict: LoadedDictionary): CharBreakdown[] {
  return Array.from(segment)
    .filter((ch) => CJK_CHAR_RE.test(ch))
    .map((ch) => {
      const singleWord = dict.words.get(ch);
      return {
        char: ch,
        hanviet: CHAR_HANVIET_OVERRIDES[ch] || singleWord?.hanviet || dict.chars.get(ch) || '—',
        pinyin: singleWord?.pinyin || undefined,
        meaning: singleWord?.meaning || undefined,
      };
    });
}

/**
 * Look up a Chinese word or character inside a sentence context.
 * Uses longest-match covering the clicked index (preferring compounds starting at index,
 * then compounds spanning index).
 */
export function lookupChinese(text: string, clickedIndex = 0): DictLookupResult {
  const dict = loadDictionary();
  const units = Array.from(text.trim());
  if (units.length === 0) {
    return {
      query: '',
      matchedWord: '',
      matchStart: 0,
      matchLength: 0,
      entry: null,
      chars: [],
    };
  }

  const idx = Math.max(0, Math.min(clickedIndex, units.length - 1));
  const maxSpan = Math.min(dict.maxWordLen, 6);

  let bestWord = '';
  let bestStart = idx;
  let bestLen = 1;
  let bestEntry: WordEntry | null = null;

  // Priority 1: longest match starting at clicked index
  for (let len = Math.min(maxSpan, units.length - idx); len >= 1; len--) {
    const candidate = units.slice(idx, idx + len).join('');
    const found = dict.words.get(candidate);
    if (found) {
      bestWord = candidate;
      bestStart = idx;
      bestLen = len;
      bestEntry = found;
      break;
    }
  }

  // Priority 2: if only 1-char or no match at idx, check if idx sits inside a longer compound word
  if (bestLen <= 1) {
    for (let len = maxSpan; len >= 2; len--) {
      const startMin = Math.max(0, idx - len + 1);
      const startMax = Math.min(idx, units.length - len);
      let foundSpan = false;
      for (let start = startMin; start <= startMax; start++) {
        const candidate = units.slice(start, start + len).join('');
        const found = dict.words.get(candidate);
        if (found) {
          bestWord = candidate;
          bestStart = start;
          bestLen = len;
          bestEntry = found;
          foundSpan = true;
          break;
        }
      }
      if (foundSpan) break;
    }
  }

  // Fallback: single clicked character
  if (!bestWord) {
    bestWord = units[idx];
    bestStart = idx;
    bestLen = 1;
  }

  const chars = buildCharBreakdown(bestWord, dict);

  // If compound wasn't in hanviet.json, synthesize clean single-char entry if available
  if (!bestEntry && chars.length > 0) {
    const joinedHv = chars
      .map((c) => c.hanviet)
      .filter((h) => h && h !== '—')
      .join(' ');
    if (joinedHv) {
      bestEntry = {
        word: bestWord,
        pinyin: chars
          .map((c) => c.pinyin)
          .filter(Boolean)
          .join(' '),
        hanviet: joinedHv,
        meaning: chars.length === 1 && chars[0].meaning ? chars[0].meaning : '',
      };
    }
  }

  return {
    query: units[idx],
    matchedWord: bestWord,
    matchStart: bestStart,
    matchLength: bestLen,
    entry: bestEntry,
    chars,
  };
}
