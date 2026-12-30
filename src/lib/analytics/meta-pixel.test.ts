import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CONTACT, demoLink, paidLink, PLANS, purchaseLink } from '@/components/landing/content';
import { isWhatsAppChat, pixelId, pixelScript, trackWhatsAppLead } from './meta-pixel';

describe('Meta Pixel', () => {
  const fbq = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { fbq });
  });
  afterEach(() => {
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fbq.mockReset();
  });

  it('is off without a valid ID', () => {
    expect(pixelId('')).toBeNull();
    expect(pixelId("1');alert(1)//")).toBeNull();
    expect(pixelId(' 123456789012345 ')).toBe('123456789012345');
    expect(pixelScript('123456789012345').match(/'PageView'/g)).toHaveLength(1);
  });

  it('sends one Lead per click and ignores quick repeats of the same button', () => {
    vi.setSystemTime(1_000_000);
    trackWhatsAppLead('Book a demo', 'nav');
    trackWhatsAppLead('Book a demo', 'nav');
    trackWhatsAppLead('Book a free demo', 'hero');
    expect(fbq).toHaveBeenCalledTimes(2);
    vi.setSystemTime(1_002_000);
    trackWhatsAppLead('Book a demo', 'nav');
    expect(fbq).toHaveBeenCalledTimes(3);
    const [, event, params, options] = fbq.mock.calls[0];
    expect([event, params]).toEqual(['Lead', { content_name: 'Book a demo', content_category: 'nav' }]);
    expect(new Set(fbq.mock.calls.map((c) => c[3].eventID)).size).toBe(3);
    expect(options.eventID).toBeTruthy();
  });

  it('never throws when the pixel is blocked or broken', () => {
    vi.stubGlobal('window', {});
    expect(() => trackWhatsAppLead('a', 'b')).not.toThrow();
    vi.stubGlobal('window', { fbq: () => { throw new Error('blocked'); } });
    expect(() => trackWhatsAppLead('c', 'd')).not.toThrow();
  });

  it('matches every sales link and nothing else', () => {
    const links = [demoLink(), ...PLANS.flatMap((p) => [purchaseLink(p), paidLink(p)])];
    for (const l of links) expect(isWhatsAppChat(l, CONTACT.phone)).toBe(true);
    for (const l of [`tel:+${CONTACT.phone}`, 'https://wa.me/?text=hi', 'https://wa.me/910000000000?text=hi', '/login']) {
      expect(isWhatsAppChat(l, CONTACT.phone)).toBe(false);
    }
  });
});
