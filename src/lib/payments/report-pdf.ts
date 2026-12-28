// ============================================================
// The daily payment report as a PDF: totals per tag, the day's list, then
// every screenshot with name, number, time and tag beneath it.
//
// Poppins is embedded (assets/fonts): it has the rupee sign and Hindi
// letters, which the built-in PDF fonts do not.
// ============================================================

import { readFile } from 'node:fs/promises';
import path from 'node:path';

import PDFDocument from 'pdfkit';
import sharp from 'sharp';

import { EXCLUDED_LABEL, RECEIPT_TAGS, TAG_LABEL, totalsOf, type Receipt } from './report-types';

const INK = '#0f172a';
const SOFT = '#64748b';
const LINE = '#e2e8f0';
const HEAD = '#0f766e';
const COLOR = { advance_paid: '#b45309', full_paid: '#047857', partial_paid: '#1d4ed8' } as const;
const W = 595.28;
const H = 841.89;
const M = 40;

const time = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).toUpperCase();
const longDay = (day: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(day));

/** Only images from our own storage, shrunk for the page. Null: could not be loaded. */
async function loadImage(url: string | null): Promise<{ data: Buffer; width: number; height: number } | null> {
  try {
    if (!url || new URL(url).origin !== new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize({ width: 1000, height: 1800, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    return null;
  }
}

export async function buildReportPdf(args: { day: string; business: string; currency: string; rows: Receipt[]; now?: Date }): Promise<Buffer> {
  const { rows } = args;
  const fonts = path.join(process.cwd(), 'assets', 'fonts');
  const [regular, bold] = await Promise.all([readFile(path.join(fonts, 'Poppins-Regular.ttf')), readFile(path.join(fonts, 'Poppins-SemiBold.ttf'))]);

  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, font: regular as unknown as string, info: { Title: `Payment report ${args.day}`, Author: args.business } });
  const out: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (c: Buffer) => out.push(c));
    doc.on('end', () => resolve(Buffer.concat(out)));
    doc.on('error', reject);
  });
  doc.registerFont('r', regular as unknown as string).registerFont('b', bold as unknown as string);

  // Emoji and scripts the font lacks would print as empty boxes.
  const glyphs = (doc.font('r') as unknown as { _font: { font: { hasGlyphForCodePoint(c: number): boolean } } })._font.font;
  const clean = (s: string | null | undefined) =>
    [...(s ?? '')].filter((c) => glyphs.hasGlyphForCodePoint(c.codePointAt(0)!)).join('').replace(/\s+/g, ' ').trim();
  const money = (n: number) => clean(new Intl.NumberFormat('en-IN', { style: 'currency', currency: args.currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n));
  const amount = (r: Receipt) => (r.amount === null ? 'Not readable' : money(r.amount));
  const label = (r: Receipt) => (r.excluded ? EXCLUDED_LABEL[r.excluded] : r.tag ? TAG_LABEL[r.tag] : 'Needs a check');
  const color = (r: Receipt) => (r.excluded || !r.tag ? SOFT : COLOR[r.tag]);
  const text = (s: string, x: number, y: number, o: { w?: number; size?: number; bold?: boolean; color?: string; align?: 'left' | 'right' | 'center' } = {}) =>
    doc
      .font(o.bold ? 'b' : 'r')
      .fontSize(o.size ?? 10)
      .fillColor(o.color ?? INK)
      .text(s, x, y, { width: o.w, height: (o.size ?? 10) * 1.5, ellipsis: true, lineBreak: o.w !== undefined, align: o.align });
  const rule = (y: number) => doc.moveTo(M, y).lineTo(W - M, y).lineWidth(0.7).strokeColor(LINE).stroke();

  // ---- Page 1: totals, then the list.
  doc.rect(0, 0, W, 112).fill(HEAD);
  text('Daily payment report', M, 28, { size: 22, bold: true, color: '#ffffff', w: W - 2 * M });
  text(longDay(args.day), M, 62, { size: 12, color: '#ccfbf1', w: 300 });
  text(clean(args.business), W - M - 200, 62, { size: 12, color: '#ccfbf1', w: 200, align: 'right' });

  const t = totalsOf(rows);
  let y = 134;
  text('Summary', M, y, { size: 13, bold: true });
  y += 26;
  const line = (name: string, count: number, sum: number | null, o: { bold?: boolean; color?: string } = {}) => {
    if (o.color) doc.circle(M + 5, y + 7.5, 4).fill(o.color);
    text(name, M + 18, y, { bold: o.bold, w: 260 });
    text(String(count), M + 290, y, { bold: o.bold, w: 60, align: 'right' });
    text(sum === null ? '' : money(sum), W - M - 140, y, { bold: o.bold, w: 140, align: 'right' });
    y += 22;
    rule(y - 5);
  };
  text('Tag', M + 18, y, { size: 9, color: SOFT });
  text('Screenshots', M + 270, y, { size: 9, color: SOFT, w: 80, align: 'right' });
  text('Total', W - M - 140, y, { size: 9, color: SOFT, w: 140, align: 'right' });
  y += 19;
  rule(y - 4);
  for (const tag of RECEIPT_TAGS) line(TAG_LABEL[tag], t.byTag[tag].count, t.byTag[tag].amount, { color: COLOR[tag] });
  if (t.untagged.count) line('Needs a check', t.untagged.count, t.untagged.amount, { color: SOFT });
  line('Total', t.all.count, t.all.amount, { bold: true });
  if (t.notCounted) line('Not counted (sent twice, failed or pending)', t.notCounted, null, { color: LINE });
  if (t.unmatched) line('Unmatched (not a registered lead)', t.unmatched, null, { color: '#dc2626' });
  y += 6;
  text('Amounts are read from the screenshots. Check them with the bank before relying on them.', M, y, { size: 8.5, color: SOFT, w: W - 2 * M });
  y += 30;

  const listHead = () => {
    text('Time', M, y, { size: 9, color: SOFT });
    text('Name', M + 62, y, { size: 9, color: SOFT });
    text('Number', M + 210, y, { size: 9, color: SOFT });
    text('Tag', M + 312, y, { size: 9, color: SOFT });
    text('Amount', W - M - 90, y, { size: 9, color: SOFT, w: 90, align: 'right' });
    y += 18;
    rule(y - 4);
  };
  if (!rows.length) text('No payment screenshots were received on this day.', M, y, { size: 12, color: SOFT, w: W - 2 * M });
  else {
    text('All screenshots of the day', M, y, { size: 13, bold: true });
    y += 24;
    listHead();
  }
  for (const r of rows) {
    if (y > H - 70) {
      doc.addPage();
      y = M;
      listHead();
    }
    if (!r.matched) doc.rect(M - 6, y - 4, W - 2 * M + 12, 21).fill('#fef2f2');
    text(time(r.received_at), M, y, { size: 9, w: 60 });
    text(clean(r.contact_name) || 'No name', M + 62, y, { size: 9, bold: true, w: 142 });
    text(clean(r.phone), M + 210, y, { size: 9, w: 98 });
    text(r.matched ? label(r) : `${r.excluded ? 'Not counted' : r.tag ? TAG_LABEL[r.tag] : 'Check'}, unmatched`, M + 312, y, { size: 9, color: r.matched ? color(r) : '#dc2626', w: 126 });
    text(amount(r), W - M - 90, y, { size: 9, bold: true, w: 90, align: 'right', color: r.excluded ? SOFT : INK });
    y += 21;
    rule(y - 4);
  }

  // ---- The screenshots, two on a page, large enough to read. A few at a
  // time: a busy day must not fill the server's memory.
  const gap = 18;
  const cw = (W - 2 * M - gap) / 2;
  const imgH = H - 2 * M - 128;
  for (let i = 0; i < rows.length; i += 2) {
    const pair = rows.slice(i, i + 2);
    const pics = await Promise.all(pair.map((r) => loadImage(r.image_url)));
    doc.addPage();
    pair.forEach((r, k) => {
      const x = M + k * (cw + gap);
      doc.roundedRect(x, M, cw, H - 2 * M - 14, 10).lineWidth(r.matched ? 0.8 : 1.6).strokeColor(r.matched ? LINE : '#dc2626').stroke();
      const pic = pics[k];
      if (pic) doc.image(pic.data, x + 8, M + 8, { fit: [cw - 16, imgH - 8], align: 'center', valign: 'center' });
      else text('The image could not be loaded', x + 8, M + imgH / 2, { color: SOFT, w: cw - 16, align: 'center' });
      let ty = M + imgH + 10;
      rule0(x, ty - 5, cw);
      text(clean(r.contact_name) || 'No name', x + 12, ty, { size: 12, bold: true, w: cw - 24 });
      text(clean(r.phone), x + 12, (ty += 20), { size: 10, w: cw - 24 });
      text(time(r.received_at), x + 12, (ty += 17), { size: 10, color: SOFT, w: cw - 24 });
      text(label(r), x + 12, (ty += 19), { size: 11, bold: true, color: color(r), w: cw - 110 });
      text(amount(r), x + cw - 102, ty, { size: 11, bold: true, w: 90, align: 'right' });
      if (!r.matched) text('Unmatched: not a registered lead', x + 12, ty + 18, { size: 9, color: '#dc2626', w: cw - 24 });
    });
  }
  function rule0(x: number, at: number, w: number) {
    doc.moveTo(x, at).lineTo(x + w, at).lineWidth(0.7).strokeColor(LINE).stroke();
  }

  const made = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(args.now ?? new Date());
  const pages = doc.bufferedPageRange().count;
  for (let p = 0; p < pages; p++) {
    doc.switchToPage(p);
    text(`Made on ${clean(made)}`, M, H - 30, { size: 8, color: SOFT });
    text(`Page ${p + 1} of ${pages}`, W - M - 100, H - 30, { size: 8, color: SOFT, w: 100, align: 'right' });
  }
  doc.end();
  return finished;
}
