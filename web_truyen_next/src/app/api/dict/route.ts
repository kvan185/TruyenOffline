import { NextRequest, NextResponse } from 'next/server';
import { lookupChinese } from '@/lib/dictionary';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const text = (searchParams.get('text') || searchParams.get('q') || '').slice(0, 64);
  const idxRaw = searchParams.get('index') || '0';
  const index = Number.parseInt(idxRaw, 10);

  if (!text.trim()) {
    return NextResponse.json(
      { success: false, error: 'Missing query text' },
      { status: 400 }
    );
  }

  const result = lookupChinese(text, Number.isFinite(index) ? index : 0);

  return NextResponse.json(
    { success: true, ...result },
    {
      headers: {
        'Cache-Control':
          process.env.NODE_ENV === 'production'
            ? 'public, max-age=86400, stale-while-revalidate=604800'
            : 'no-store',
      },
    }
  );
}
