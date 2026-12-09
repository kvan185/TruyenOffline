import { MetadataRoute } from 'next';
import { getAllStories } from '@/lib/stories';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'http://localhost:8088';
  const stories = getAllStories();

  const storyEntries: MetadataRoute.Sitemap = stories.map((s) => ({
    url: `${baseUrl}/truyen/${s.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const chapterEntries: MetadataRoute.Sitemap = stories.flatMap((s) =>
    s.chapters.map((ch) => ({
      url: `${baseUrl}/truyen/${s.slug}/chuong-${ch.number}`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    }))
  );

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/profile`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.5,
    },
    ...storyEntries,
    ...chapterEntries,
  ];
}
