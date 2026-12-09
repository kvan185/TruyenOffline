import { notFound, redirect } from 'next/navigation';
import { getNovelBySlug } from '@/lib/novels';

export default async function LegacyNovelRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const novel = getNovelBySlug(slug);
  if (!novel) notFound();
  redirect(`/truyen/${novel.slug}`);
}
