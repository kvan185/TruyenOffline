import { notFound, redirect } from 'next/navigation';
import { getNovelBySlug, parseChapterParam } from '@/lib/novels';

export default async function LegacyChapterRedirectPage({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}) {
  const { slug, chapter } = await params;
  const novel = getNovelBySlug(slug);
  const chapId = parseChapterParam(chapter);
  if (!novel || !chapId) notFound();
  redirect(`/truyen/${novel.slug}/${chapId}`);
}
