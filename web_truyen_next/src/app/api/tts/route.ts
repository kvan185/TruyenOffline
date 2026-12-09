import { NextRequest, NextResponse } from 'next/server';

const MAX_TEXT_LENGTH = 2400;
const CHUNK_MAX_CHARS = 170;
const CACHE_LIMIT = 240;

// Bounded in-memory LRU cache so repeated sentences & prefetches return in 0ms
const audioCache = new Map<string, Buffer>();

function getCached(key: string): Buffer | null {
  const hit = audioCache.get(key);
  if (!hit) return null;
  audioCache.delete(key);
  audioCache.set(key, hit);
  return hit;
}

function setCached(key: string, buf: Buffer) {
  if (audioCache.has(key)) audioCache.delete(key);
  audioCache.set(key, buf);
  if (audioCache.size > CACHE_LIMIT) {
    const oldest = audioCache.keys().next().value;
    if (oldest) audioCache.delete(oldest);
  }
}

/**
 * Split long paragraphs into natural speech chunks <= CHUNK_MAX_CHARS
 * at sentence or clause punctuation boundaries without cutting mid-word.
 */
function splitTextForTts(input: string, maxLen = CHUNK_MAX_CHARS): string[] {
  const clean = input.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  // Split after sentence/clause punctuation first
  const tokens = clean.split(/(?<=[.!?。！？；;：:…，,、])\s*/);
  const chunks: string[] = [];
  let current = '';

  const pushLongSegment = (seg: string) => {
    let rem = seg.trim();
    while (rem.length > maxLen) {
      // Find last space before maxLen (for Vietnamese), else hard cut at maxLen (for Chinese)
      let cut = rem.lastIndexOf(' ', maxLen);
      if (cut < Math.floor(maxLen * 0.45)) {
        cut = maxLen;
      }
      chunks.push(rem.slice(0, cut).trim());
      rem = rem.slice(cut).trim();
    }
    if (rem) current = rem;
  };

  for (const rawTok of tokens) {
    const tok = rawTok.trim();
    if (!tok) continue;

    if (!current) {
      if (tok.length <= maxLen) {
        current = tok;
      } else {
        pushLongSegment(tok);
      }
    } else if (current.length + 1 + tok.length <= maxLen) {
      current = `${current} ${tok}`;
    } else {
      chunks.push(current);
      current = '';
      if (tok.length <= maxLen) {
        current = tok;
      } else {
        pushLongSegment(tok);
      }
    }
  }

  if (current) chunks.push(current);
  return chunks.filter(Boolean);
}

async function fetchSingleTtsChunk(tl: string, text: string): Promise<Buffer> {
  const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${encodeURIComponent(
    tl
  )}&q=${encodeURIComponent(text)}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Referer: 'https://translate.google.com/',
    },
  });

  if (!res.ok) {
    throw new Error(`Upstream TTS HTTP ${res.status}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const langParam = (searchParams.get('lang') || 'vi').toLowerCase();
  const rawText = (searchParams.get('text') || '').trim();

  if (!rawText) {
    return NextResponse.json({ error: 'Missing text parameter' }, { status: 400 });
  }

  const tl = langParam.startsWith('zh') ? 'zh-CN' : 'vi';
  const text = rawText.slice(0, MAX_TEXT_LENGTH);
  const cacheKey = `${tl}::${text}`;

  const cached = getCached(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(cached.length),
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  }

  const chunks = splitTextForTts(text);
  if (!chunks.length) {
    return NextResponse.json({ error: 'Empty speakable text' }, { status: 400 });
  }

  try {
    const buffers = await Promise.all(chunks.map((c) => fetchSingleTtsChunk(tl, c)));
    const combined = Buffer.concat(buffers);
    if (combined.length > 0) {
      setCached(cacheKey, combined);
    }

    return new NextResponse(new Uint8Array(combined), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(combined.length),
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'TTS synthesis failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
