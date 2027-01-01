import type { MetadataRoute } from 'next';
import { getAllGenres, getAllNovels, getNovelBySlug } from '@/lib/novels';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:8088';
  const novels = getAllNovels();
  const genres = getAllGenres(novels);

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/truyen-full`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/offline`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ];

  const genreEntries: MetadataRoute.Sitemap = genres.map((g) => ({
    url: `${baseUrl}/the-loai/${g.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.75,
  }));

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
    ...staticEntries,
    ...genreEntries,
    ...novelEntries,
    ...chapterEntries,
  ];
}
