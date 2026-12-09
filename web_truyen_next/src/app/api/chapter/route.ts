import { NextRequest, NextResponse } from 'next/server';
import { extractChapter } from '@/lib/chapterExtractor';
import { getStoryBySlug } from '@/lib/database';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const noStr = searchParams.get('no') || searchParams.get('chapNo');

  if (!slug || !noStr) {
    return NextResponse.json({ error: 'Missing slug or chapter number' }, { status: 400 });
  }

  const chapNo = parseInt(noStr, 10);
  if (isNaN(chapNo) || chapNo < 1) {
    return NextResponse.json({ error: 'Invalid chapter number' }, { status: 400 });
  }

  // Extract real chapter
  const realChapter = extractChapter(slug, chapNo);
  if (realChapter) {
    return NextResponse.json({
      success: true,
      chapter: realChapter
    });
  }

  // Fallback to database sample or generic chapter if not found
  const story = getStoryBySlug(slug);
  const sample = story?.sampleChapters.find(c => c.no === chapNo);
  if (sample) {
    return NextResponse.json({
      success: true,
      chapter: sample
    });
  }

  return NextResponse.json({
    success: true,
    chapter: {
      no: chapNo,
      title_vi: `Chương ${chapNo}`,
      title_cn: `第${chapNo}章`,
      content_vi: `Đang cập nhật nội dung chương ${chapNo}...`,
      content_cn: `第${chapNo}章内容更新中...`
    }
  });
}
