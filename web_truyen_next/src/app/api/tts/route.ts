import { NextRequest, NextResponse } from 'next/server';
import { EDGE_NEURAL_VOICES, synthesizeEdgeNeural } from '@/lib/edgeNeuralTts';

const MAX_TEXT_LENGTH = 2400;
const GOOGLE_CHUNK_MAX_CHARS = 170;
const EDGE_CHUNK_MAX_CHARS = 650;
const CACHE_LIMIT = 300;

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
 * Split long paragraphs into natural speech chunks <= maxLen
 * at sentence or clause punctuation boundaries without cutting mid-word.
 */
function splitTextForTts(input: string, maxLen: number): string[] {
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

async function fetchGoogleTtsChunk(tl: string, text: string): Promise<Buffer> {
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
    throw new Error(`Upstream Google TTS HTTP ${res.status}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function synthesizeViaGoogle(tl: string, text: string): Promise<Buffer> {
  const chunks = splitTextForTts(text, GOOGLE_CHUNK_MAX_CHARS);
  if (!chunks.length) return Buffer.alloc(0);
  const buffers = await Promise.all(chunks.map((c) => fetchGoogleTtsChunk(tl, c)));
  return Buffer.concat(buffers);
}

function resolveVoiceKey(langParam: string, voiceParam: string): {
  voiceKey: string;
  isZh: boolean;
  googleTl: string;
} {
  const isZh = langParam.startsWith('zh') || voiceParam.startsWith('zh-') || voiceParam === 'google-zh';
  const defaultVoice = isZh ? 'zh-yunxi' : 'vi-hoaimy';

  let voiceKey = voiceParam || defaultVoice;
  if (isZh && !voiceKey.startsWith('zh-') && voiceKey !== 'google-zh') {
    voiceKey = defaultVoice;
  } else if (!isZh && !voiceKey.startsWith('vi-') && voiceKey !== 'google-vi') {
    voiceKey = defaultVoice;
  }

  if (voiceKey !== 'google-vi' && voiceKey !== 'google-zh' && !(voiceKey in EDGE_NEURAL_VOICES)) {
    voiceKey = defaultVoice;
  }

  const googleTl =
    voiceKey === 'zh-hsiaochen'
      ? 'zh-TW'
      : voiceKey === 'zh-hiugaai'
      ? 'yue'
      : isZh
      ? 'zh-CN'
      : 'vi';
  return { voiceKey, isZh, googleTl };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const langParam = (searchParams.get('lang') || 'vi').toLowerCase();
  const voiceParam = (searchParams.get('voice') || '').trim().toLowerCase();
  const rawText = (searchParams.get('text') || '').trim();

  if (!rawText) {
    return NextResponse.json({ error: 'Missing text parameter' }, { status: 400 });
  }

  const { voiceKey, googleTl } = resolveVoiceKey(langParam, voiceParam);
  const text = rawText.slice(0, MAX_TEXT_LENGTH);
  const cacheKey = `${voiceKey}::${text}`;

  const cached = getCached(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(cached.length),
        'X-TTS-Voice': voiceKey,
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  }

  try {
    let combined: Buffer = Buffer.alloc(0);
    let usedVoice = voiceKey;

    if (voiceKey in EDGE_NEURAL_VOICES) {
      const edgeChunks = splitTextForTts(text, EDGE_CHUNK_MAX_CHARS);
      if (!edgeChunks.length) {
        return NextResponse.json({ error: 'Empty speakable text' }, { status: 400 });
      }
      try {
        const buffers: Buffer[] = [];
        for (const chunk of edgeChunks) {
          buffers.push(await synthesizeEdgeNeural(voiceKey, chunk));
        }
        combined = Buffer.concat(buffers);
      } catch {
        // Automatic fallback to Google TTS if Edge Neural WS is temporarily unreachable
        combined = Buffer.alloc(0);
      }
    }

    if (combined.length === 0) {
      usedVoice = googleTl === 'vi' ? 'google-vi' : 'google-zh';
      combined = await synthesizeViaGoogle(googleTl, text);
    }

    if (combined.length === 0) {
      return NextResponse.json({ error: 'Empty synthesized audio' }, { status: 502 });
    }

    // Only cache under requested neural key if neural succeeded (or if Google was explicitly requested)
    if (usedVoice === voiceKey) {
      setCached(cacheKey, combined);
    }

    return new NextResponse(new Uint8Array(combined), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(combined.length),
        'X-TTS-Voice': usedVoice,
        'Cache-Control':
          usedVoice === voiceKey ? 'public, max-age=86400, immutable' : 'no-store',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'TTS synthesis failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
