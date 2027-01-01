export interface VocabEntry {
  word: string;
  pinyin: string;
  hanviet: string;
  meaning: string;
  novelSlug: string;
  novelTitle: string;
  chapterId: number;
  savedAt: number;
}

const VOCAB_KEY = 'to_vocab_book_v1';
const MAX_VOCAB_ENTRIES = 2000;

function dispatchVocabChanged(list: VocabEntry[]): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('vocab-book-changed', { detail: list }));
}

export function loadVocabList(): VocabEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(VOCAB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as VocabEntry[])
      .filter((item) => item && typeof item.word === 'string' && item.word.trim().length > 0)
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch {
    return [];
  }
}

export function isWordSaved(word: string, list?: VocabEntry[]): boolean {
  const target = word.trim();
  if (!target) return false;
  const source = list ?? loadVocabList();
  return source.some((item) => item.word === target);
}

export function saveVocabEntry(
  entry: Omit<VocabEntry, 'savedAt'>
): VocabEntry[] {
  if (typeof window === 'undefined') return [];
  const word = entry.word.trim();
  if (!word) return loadVocabList();

  const current = loadVocabList().filter((item) => item.word !== word);
  const next: VocabEntry[] = [
    {
      word,
      pinyin: entry.pinyin.trim(),
      hanviet: entry.hanviet.trim(),
      meaning: entry.meaning.trim(),
      novelSlug: entry.novelSlug,
      novelTitle: entry.novelTitle,
      chapterId: entry.chapterId,
      savedAt: Date.now(),
    },
    ...current,
  ].slice(0, MAX_VOCAB_ENTRIES);

  try {
    localStorage.setItem(VOCAB_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  dispatchVocabChanged(next);
  return next;
}

export function removeVocabEntry(word: string): VocabEntry[] {
  if (typeof window === 'undefined') return [];
  const target = word.trim();
  const next = loadVocabList().filter((item) => item.word !== target);
  try {
    localStorage.setItem(VOCAB_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  dispatchVocabChanged(next);
  return next;
}

function sanitizeTsvCell(val: string): string {
  return (val || '').replace(/[\t\r\n]+/g, ' ').trim();
}

/**
 * Generates an Anki-ready TSV string:
 * Col 1: Hanzi (Front)
 * Col 2: Pinyin
 * Col 3: Hán-Việt
 * Col 4: Meaning (Vietnamese)
 * Col 5: Source context (Novel + Chapter)
 */
export function exportVocabTSV(entries?: VocabEntry[]): string {
  const list = entries ?? loadVocabList();
  const lines = list.map((e) => {
    const meaningClean = e.meaning
      ? e.meaning.split('/').slice(0, 6).join(' • ')
      : '';
    const ctx = e.novelTitle ? `${e.novelTitle} (Ch.${e.chapterId})` : '';
    return [
      sanitizeTsvCell(e.word),
      sanitizeTsvCell(e.pinyin),
      sanitizeTsvCell(e.hanviet),
      sanitizeTsvCell(meaningClean),
      sanitizeTsvCell(ctx),
    ].join('\t');
  });
  return lines.join('\n');
}

export function downloadVocabTSV(entries?: VocabEntry[]): void {
  if (typeof window === 'undefined') return;
  const tsv = exportVocabTSV(entries);
  if (!tsv) return;
  const blob = new Blob(['\uFEFF' + tsv], { type: 'text/tab-separated-values;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `so-tu-vung-han-viet-${dateStr}.tsv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
