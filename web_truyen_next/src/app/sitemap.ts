import type { MetadataRoute } from 'next';
import { getAllNovels, getNovelBySlug } from '@/lib/novels';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:8088';
  const novels = getAllNovels();

  const novelEntries: MetadataRoute.Sitemap = novels.map((n) => ({
    url: `${baseUrl}/truyen/${n.slug}`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: 0.9,
  }));

  const chapterEntries: MetadataRoute.Sitemap = novels.flatMap((n) => {
    const detail = getNovelBySlug(n.slug);
    if (!detail) return [];
    return detail.chapters.map((ch) => ({
      url: `${baseUrl}/truyen/${n.slug}/${ch.id}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    }));
  });

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    ...novelEntries,
    ...chapterEntries,
  ];
}
