import type { MetadataRoute } from 'next';

import { LEGAL_PAGES, legalHref } from '@/components/landing/legal-content';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    ...LEGAL_PAGES.map((p) => ({ url: `${SITE_URL}${legalHref(p.slug)}`, changeFrequency: 'yearly' as const, priority: 0.3 })),
  ];
}
