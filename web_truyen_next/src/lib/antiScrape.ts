import type { NextRequest } from 'next/server';

const SCRAPER_UA_PATTERNS = [
  'python-requests',
  'python-urllib',
  'aiohttp',
  'httpx',
  'curl/',
  'wget/',
  'scrapy',
  'go-http-client',
  'java/',
  'apache-httpclient',
  'okhttp',
  'node-fetch',
  'undici',
  'axios/',
  'puppeteer',
  'playwright',
  'selenium',
  'headlesschrome',
  'phantomjs',
  'postmanruntime',
  'insomnia',
];

const SEARCH_ENGINE_BOTS = [
  'googlebot',
  'bingbot',
  'duckduckbot',
  'slurp',
  'applebot',
];

interface RateWindow {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __chapterRateMap?: Map<string, RateWindow>;
};

const rateMap = globalForRateLimit.__chapterRateMap ?? new Map<string, RateWindow>();
globalForRateLimit.__chapterRateMap = rateMap;

const MAX_CACHE_KEYS = 5000;

export function getClientIpFromHeaders(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function isScraperUserAgent(uaRaw: string | null | undefined, allowSearchBots = false): boolean {
  const ua = (uaRaw || '').trim().toLowerCase();
  if (!ua || ua.length < 10) return true;

  if (allowSearchBots && SEARCH_ENGINE_BOTS.some((b) => ua.includes(b))) {
    return false;
  }

  return SCRAPER_UA_PATTERNS.some((pattern) => ua.includes(pattern));
}

export function isAllowedChapterApiRequest(request: NextRequest): boolean {
  const ua = request.headers.get('user-agent');
  if (isScraperUserAgent(ua, false)) return false;

  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  return true;
}

export function checkChapterRateLimit(
  ip: string,
  maxPerMinute = 35,
  maxPerHour = 220
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const oneMinuteAgo = now - 60_000;
  const oneHourAgo = now - 3_600_000;

  if (rateMap.size > MAX_CACHE_KEYS) {
    for (const [key, entry] of rateMap.entries()) {
      const fresh = entry.timestamps.filter((t) => t > oneHourAgo);
      if (fresh.length === 0) {
        rateMap.delete(key);
      } else {
        entry.timestamps = fresh;
      }
    }
  }

  const current = rateMap.get(ip) ?? { timestamps: [] };
  current.timestamps = current.timestamps.filter((t) => t > oneHourAgo);

  const countLastMinute = current.timestamps.filter((t) => t > oneMinuteAgo).length;
  if (countLastMinute >= maxPerMinute) {
    rateMap.set(ip, current);
    return { allowed: false, retryAfterSec: 60 };
  }

  if (current.timestamps.length >= maxPerHour) {
    rateMap.set(ip, current);
    return { allowed: false, retryAfterSec: 300 };
  }

  current.timestamps.push(now);
  rateMap.set(ip, current);
  return { allowed: true, retryAfterSec: 0 };
}
