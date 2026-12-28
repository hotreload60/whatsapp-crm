import { writeFileSync } from 'node:fs';

import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildReportPdf } from './report-pdf';
import type { Receipt } from './report-types';

const row = (n: number, x: Partial<Receipt> = {}): Receipt => ({
  id: `r${n}`, contact_id: 'p', conversation_id: 'v', contact_name: `Person ${n}`, phone: '+91 90000 0000' + n, received_at: `2026-12-28T0${n}:15:00Z`,
  amount: 1000, image_url: 'https://db.test/storage/x.jpg', tag: 'advance_paid', excluded: null, matched: true, edited_at: null, ...x,
});

describe('payment report PDF', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.unstubAllEnvs()));

  it('one summary, then two screenshots a page; names in Hindi, missing and foreign images are fine', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test');
    const shot = await sharp(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="540" height="1170"><rect width="540" height="1170" fill="#f1f5f9"/><rect width="540" height="420" fill="#16a34a"/><circle cx="270" cy="200" r="80" fill="#fff"/><rect x="60" y="480" width="420" height="60" fill="#94a3b8"/><rect x="60" y="580" width="300" height="36" fill="#cbd5e1"/></svg>'),
    ).jpeg().toBuffer();
    const fetched = vi.fn(async () => new Response(new Uint8Array(shot)));
    vi.stubGlobal('fetch', fetched);
    const pdf = await buildReportPdf({
      day: '2026-12-28',
      business: 'Example Fitness',
      currency: 'INR',
      now: new Date('2026-12-28T17:30:00Z'),
      rows: [
        row(1),
        row(2, { contact_name: 'आशा शर्मा 🌸', amount: 13600, tag: 'full_paid' }),
        row(3, { contact_name: 'A very long name that does not fit in the column at all', amount: 5000, tag: 'partial_paid' }),
        row(4, { tag: null, excluded: 'repeat' }),
        row(5, { matched: false, contact_name: null, amount: null, tag: null, image_url: 'https://evil.test/x.jpg' }),
      ],
    });
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, pdf);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(4);
    // Never fetches an address outside our own storage.
    expect(fetched).toHaveBeenCalledTimes(4);
  });

  it('a day without screenshots is one page', async () => {
    const pdf = await buildReportPdf({ day: '2026-12-28', business: '', currency: 'INR', rows: [] });
    expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  });
});
