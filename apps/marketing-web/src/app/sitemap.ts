import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteOrigin = 'https://fitmantra.in';
  return [
    {
      url: `${siteOrigin}/`,
      changeFrequency: 'weekly',
      priority: 1
    },
    {
      url: `${siteOrigin}/contact`,
      changeFrequency: 'monthly',
      priority: 0.8
    }
  ];
}
