import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  const siteOrigin = 'https://fitmantra.in';
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/contact']
    },
    sitemap: `${siteOrigin}/sitemap.xml`
  };
}
