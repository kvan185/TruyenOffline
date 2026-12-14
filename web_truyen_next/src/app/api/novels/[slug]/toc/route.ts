import { NextResponse } from 'next/server';
import { getNovelBySlug } from '@/lib/novels';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const novel = getNovelBySlug(slug);
  if (!novel) {
    return NextResponse.json({ ok: false, chapters: [] }, { status: 404 });
  }
  return NextResponse.json(
    { ok: true, chapters: novel.chapters },
    {
      headers: {
        'Cache-Control':
          process.env.NODE_ENV === 'production'
            ? 'public, max-age=300, stale-while-revalidate=3600'
            : 'no-store',
      },
    }
  );
}
