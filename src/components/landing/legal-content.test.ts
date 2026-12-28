import { describe, expect, it } from 'vitest';

import sitemap from '@/app/sitemap';
import { DELETE_AFTER_DAYS, ARCHIVE_AFTER_DAYS } from '@/lib/ai/chats/archive';
import { SESSION_MAX_DAYS } from '@/lib/auth/session-policy';
import { LEGAL_PAGES, legalHref, legalPage } from './legal-content';

describe('policy pages', () => {
  it('has the pages the footer promises, each with unique section links', () => {
    for (const slug of ['privacy', 'terms', 'refunds', 'cookies', 'acceptable-use', 'data-deletion', 'security', 'contact']) {
      const page = legalPage(slug)!;
      expect(page, slug).toBeTruthy();
      const ids = page.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('lists every page in the sitemap', () => {
    const urls = sitemap().map((x) => x.url);
    for (const p of LEGAL_PAGES) expect(urls.some((u) => u.endsWith(legalHref(p.slug)))).toBe(true);
  });

  it('states the same time limits as the code', () => {
    const text = JSON.stringify(legalPage('privacy'));
    expect(text).toContain(`archive after ${ARCHIVE_AFTER_DAYS} days`);
    expect(text).toContain(`deleted after ${DELETE_AFTER_DAYS} days`);
    expect(text).toContain(`at most ${SESSION_MAX_DAYS} days`);
  });
});
