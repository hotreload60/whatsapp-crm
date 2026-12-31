import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pixelId, pixelScript, trackLead } from './meta-pixel';

describe('Meta Pixel', () => {
  const fbq = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('window', { fbq });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fbq.mockReset();
  });

  it('is off without a valid ID', () => {
    expect(pixelId('')).toBeNull();
    expect(pixelId("1');alert(1)//")).toBeNull();
    expect(pixelId(' 123456789012345 ')).toBe('123456789012345');
    expect(pixelScript('123456789012345').match(/'PageView'/g)).toHaveLength(1);
  });

  it('sends a Lead with only the button name and place', () => {
    trackLead('Book a free demo', 'hero');
    expect(fbq).toHaveBeenCalledTimes(1);
    const [command, event, params, options] = fbq.mock.calls[0];
    expect([command, event, params]).toEqual(['track', 'Lead', { content_name: 'Book a free demo', content_category: 'hero' }]);
    expect(options.eventID).toBeTruthy();
  });

  it('never throws when the pixel is blocked or broken', () => {
    vi.stubGlobal('window', {});
    expect(() => trackLead('a', 'b')).not.toThrow();
    vi.stubGlobal('window', { fbq: () => { throw new Error('blocked'); } });
    expect(() => trackLead('c', 'd')).not.toThrow();
  });
});
