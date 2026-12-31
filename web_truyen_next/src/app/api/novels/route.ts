import { NextRequest, NextResponse } from 'next/server';
import { getAllNovels, searchNovelsAndChapters, type NovelSummary } from '@/lib/novels';

function sanitizeNovel(n: NovelSummary) {
  return {
    slug: n.slug,
    novel: n.novel,
    original: n.original,
    author: n.author,
    description: n.description,
    genres: n.genres,
    status: n.status,
    chapterCount: n.chapterCount,
    totalExpected: n.totalExpected ?? null,
    firstChapterId: n.firstChapterId,
    lastChapterId: n.lastChapterId,
    accentColor: n.accentColor,
    cover: n.cover ?? null,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') || '').trim();

  const cacheHeader =
    process.env.NODE_ENV === 'production'
      ? 'public, max-age=120, stale-while-revalidate=1800'
      : 'no-store';

  if (query) {
    const results = searchNovelsAndChapters(query).map((r) => ({
      novel: sanitizeNovel(r.novel),
      matchedChapters: r.matchedChapters,
    }));
    return NextResponse.json(
      { ok: true, query, results },
      { headers: { 'Cache-Control': cacheHeader } }
    );
  }

  const novels = getAllNovels();
  const totalChapters = novels.reduce((sum, n) => sum + n.chapterCount, 0);

  return NextResponse.json(
    {
      ok: true,
      totalNovels: novels.length,
      totalChapters,
      novels: novels.map(sanitizeNovel),
    },
    { headers: { 'Cache-Control': cacheHeader } }
  );
}
