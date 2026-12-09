import { NextRequest, NextResponse } from 'next/server';
import { getChapterData, getNovelBySlug, parseChapterParam } from '@/lib/novels';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const rawId = searchParams.get('id') || searchParams.get('no') || searchParams.get('chapNo');

  if (!slug || !rawId) {
    return NextResponse.json(
      { success: false, error: 'Missing slug or chapter id' },
      { status: 400 }
    );
  }

  const chapId = parseChapterParam(rawId);
  if (!chapId) {
    return NextResponse.json(
      { success: false, error: 'Invalid chapter id' },
      { status: 400 }
    );
  }

  const novel = getNovelBySlug(slug);
  if (!novel) {
    return NextResponse.json(
      { success: false, error: 'Novel not found' },
      { status: 404 }
    );
  }

  const chapter = getChapterData(slug, chapId);
  if (!chapter) {
    return NextResponse.json(
      { success: false, error: 'Chapter not found' },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      novel: novel.novel,
      slug: novel.slug,
      chapter,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    }
  );
}
