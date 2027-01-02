'use client';

// Payments → Daily report: every payment screenshot people sent on WhatsApp
// on one day, totals per tag, and the PDF (migration 124).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, EyeOff, FileCheck2, FileText, ImageOff, Loader2, Pencil, TriangleAlert } from 'lucide-react';
import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import { toast } from 'sonner';

import { PageGuide } from '@/components/guide/page-guide';
import { Button, buttonVariants } from '@/components/ui/button';
import { confirmDialog, promptDialog } from '@/components/ui/confirm-dialog';
import { EXCLUDED_LABEL, RECEIPT_TAGS, TAG_LABEL, totalsOf, type Excluded, type Receipt, type ReceiptTag } from '@/lib/payments/report-types';
import { cn } from '@/lib/utils';

interface Data {
  day: string;
  rows: Receipt[];
  /** Admins only. */
  hidden: Receipt[];
  canHide: boolean;
  unread: { conversation_id: string; name: string | null; phone: string | null; received_at: string }[];
  canEdit: boolean;
  currency: string;
  saved: { day: string; screenshots: number; generated_at: string }[];
}

const TONE: Record<ReceiptTag, { chip: string; bar: string }> = {
  advance_paid: { chip: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', bar: 'bg-amber-500' },
  full_paid: { chip: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300', bar: 'bg-emerald-500' },
  partial_paid: { chip: 'bg-blue-500/15 text-blue-800 dark:text-blue-300', bar: 'bg-blue-500' },
};

/** Today in India, YYYY-MM-DD. */
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const shift = (day: string, by: number) => new Date(Date.parse(day) + by * 864e5).toISOString().slice(0, 10);
const niceDay = (day: string, long = false) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', year: long ? 'numeric' : undefined }).format(new Date(day));
const time = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));

export default function DailyReportPage() {
  const [day, setDay] = useState(today);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const wanted = useRef(day);

  const load = useCallback(async (d: string) => {
    wanted.current = d;
    setFailed(null);
    try {
      const res = await fetch(`/api/payments/daily-report?date=${d}`);
      const json = await res.json().catch(() => ({}));
      if (wanted.current !== d) return; // another day was picked meanwhile
      if (!res.ok) return setFailed(json?.error === 'not_ready' ? 'not_ready' : json?.error || 'Could not load the report');
      setData(json);
    } catch {
      if (wanted.current === d) setFailed('Could not load the report');
    }
  }, []);
  useEffect(() => {
    void load(day);
  }, [day, load]);

  const current = data?.day === day ? data : null;
  const totals = useMemo(() => totalsOf(current?.rows ?? []), [current]);
  const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: current?.currency ?? 'INR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);

  async function change(r: Receipt, body: { value?: string; amount?: number }) {
    setBusy(r.id);
    try {
      const res = await fetch('/api/payments/daily-report', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: r.id, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(json?.error || 'Could not save');
      if (wanted.current === day) await load(day); // else another day was picked meanwhile
      toast.success('Saved');
    } catch {
      toast.error('Could not save');
    } finally {
      setBusy(null);
    }
  }

  async function hide(r: Receipt) {
    const ok = await confirmDialog({
      title: 'Hide this screenshot?',
      description: 'Use this for tests and wrong images. It leaves the report, the totals and new PDFs. The chat stays as it is, and you can bring it back at the bottom of this day.',
      confirmLabel: 'Hide',
    });
    if (ok) await change(r, { value: 'hidden' });
  }

  async function editAmount(r: Receipt) {
    const v = await promptDialog({ title: 'Amount on the screenshot', defaultValue: r.amount === null ? '' : String(r.amount), confirmLabel: 'Save' });
    if (v === null) return;
    const n = Number(v.replace(/[,\s₹]/g, ''));
    if (!(n > 0)) return void toast.error('Enter the amount');
    await change(r, { amount: n });
  }

  async function download(d: string, saved = false) {
    setBusy(saved ? `saved-${d}` : 'pdf');
    try {
      const res = await fetch(`/api/payments/daily-report/pdf?date=${d}${saved ? '&saved=1' : ''}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        return void toast.error(json?.error || 'Could not make the PDF');
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `payment-report-${d}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error('Could not make the PDF');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/payments" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Payments
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">Daily report</h1>
            <PageGuide module="dailyReport" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Every payment screenshot sent to you on WhatsApp, day by day.</p>
        </div>
        <Button onClick={() => void download(day)} disabled={!current || busy === 'pdf'} className="h-10">
          {busy === 'pdf' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
          Download PDF
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="size-10" aria-label="Previous day" onClick={() => setDay(shift(day, -1))}>
          <ChevronLeft className="size-4" />
        </Button>
        <input
          type="date"
          aria-label="Day"
          value={day}
          max={today()}
          onChange={(e) => e.target.value && e.target.value <= today() && setDay(e.target.value)}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        />
        <Button variant="outline" size="icon" className="size-10" aria-label="Next day" disabled={day >= today()} onClick={() => setDay(shift(day, 1))}>
          <ChevronRight className="size-4" />
        </Button>
        <p className="ml-1 text-sm font-medium text-foreground">{day === today() ? 'Today' : niceDay(day, true)}</p>
      </div>

      {failed ? (
        <div role="alert" className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="font-semibold text-foreground">{failed === 'not_ready' ? 'The daily report is not set up yet' : failed}</p>
          <p className="mt-1 text-sm text-muted-foreground">{failed === 'not_ready' ? 'Database update 124 must be run first.' : 'Check your connection and try again.'}</p>
          {failed !== 'not_ready' && (
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void load(day)}>
              Try again
            </Button>
          )}
        </div>
      ) : !current ? (
        <div className="flex h-56 items-center justify-center" role="status" aria-label="Loading">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <section aria-label="Totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl bg-primary px-5 py-4 text-primary-foreground">
              <p className="text-sm font-medium">All payments</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{money(totals.all.amount)}</p>
              <p className="mt-0.5 text-sm">{totals.all.count === 1 ? '1 screenshot' : `${totals.all.count} screenshots`}</p>
            </div>
            {RECEIPT_TAGS.map((tag) => (
              <div key={tag} className="relative overflow-hidden rounded-2xl border border-border bg-card px-5 py-4">
                <span className={cn('absolute inset-y-0 left-0 w-1.5', TONE[tag].bar)} aria-hidden />
                <p className="text-sm font-medium text-muted-foreground">{TAG_LABEL[tag]}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{money(totals.byTag[tag].amount)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{totals.byTag[tag].count === 1 ? '1 screenshot' : `${totals.byTag[tag].count} screenshots`}</p>
              </div>
            ))}
          </section>

          {(totals.unmatched > 0 || totals.noAmount > 0 || totals.notCounted > 0 || current.unread.length > 0) && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
              <p className="flex items-center gap-2 font-semibold">
                <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden /> Please check
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-6">
                {totals.unmatched > 0 && <li>{totals.unmatched} from a number that is not a registered lead (marked red below).</li>}
                {totals.noAmount > 0 && <li>{totals.noAmount} where the amount could not be read. Type it in so the total is right.</li>}
                {totals.notCounted > 0 && <li>{totals.notCounted} not counted in the totals: sent twice, or the payment failed or is pending.</li>}
                {current.unread.length > 0 && (
                  <li>
                    {current.unread.length} image{current.unread.length === 1 ? '' : 's'} could not be read and may be a payment:{' '}
                    {current.unread.map((u, i) => (
                      <span key={`${u.conversation_id}-${u.received_at}`}>
                        {i > 0 && ', '}
                        <Link href={`/inbox?c=${u.conversation_id}`} className="font-medium underline underline-offset-2">
                          {u.name || u.phone || 'Open chat'} ({time(u.received_at)})
                        </Link>
                      </span>
                    ))}
                  </li>
                )}
              </ul>
            </div>
          )}

          {current.rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <FileText className="mx-auto size-9 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-lg font-semibold text-foreground">No payment screenshots {day === today() ? 'yet today' : 'on this day'}</p>
              <p className="mt-1 text-sm text-muted-foreground">They appear here by themselves when someone sends one on WhatsApp.</p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {current.rows.map((r) => (
                <ReceiptCard key={r.id} r={r} canEdit={current.canEdit} busy={busy === r.id} money={money} onTag={(value) => void change(r, { value })} onAmount={() => void editAmount(r)} onHide={current.canHide ? () => void hide(r) : undefined} />
              ))}
            </ul>
          )}

          {current.hidden.length > 0 && (
            <details className="rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer text-sm font-semibold text-foreground">Hidden ({current.hidden.length})</summary>
              <p className="mt-2 text-sm text-muted-foreground">Not in the report, the totals or the PDF. To bring one back, pick a tag on its card.</p>
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {current.hidden.map((r) => (
                  <ReceiptCard key={r.id} r={r} canEdit busy={busy === r.id} money={money} onTag={(value) => void change(r, { value })} onAmount={() => void editAmount(r)} />
                ))}
              </ul>
            </details>
          )}

          {current.saved.length > 0 && (
            <section aria-labelledby="saved" className="rounded-2xl border border-border bg-card p-4">
              <h2 id="saved" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <FileCheck2 className="size-4 text-primary" aria-hidden /> Saved every night at 11 PM
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {current.saved.map((s) => (
                  <button
                    key={s.day}
                    type="button"
                    disabled={busy === `saved-${s.day}`}
                    onClick={() => void download(s.day, true)}
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-9')}
                  >
                    {busy === `saved-${s.day}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
                    {niceDay(s.day)} <span className="text-muted-foreground">· {s.screenshots}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ReceiptCard({
  r,
  canEdit,
  busy,
  money,
  onTag,
  onAmount,
  onHide,
}: {
  r: Receipt;
  canEdit: boolean;
  busy: boolean;
  money: (n: number) => string;
  onTag: (value: string) => void;
  onAmount: () => void;
  onHide?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const name = r.contact_name || 'No name';
  const value = r.excluded ?? r.tag ?? '';
  const label = r.excluded ? EXCLUDED_LABEL[r.excluded] : r.tag ? TAG_LABEL[r.tag] : 'Needs a check';
  const chip = r.excluded || !r.tag ? 'bg-muted text-muted-foreground' : TONE[r.tag].chip;
  return (
    <li className={cn('flex flex-col overflow-hidden rounded-2xl border bg-card', r.matched ? 'border-border' : 'border-2 border-red-500', busy && 'opacity-60')}>
      {r.image_url && !broken ? (
        <a href={r.image_url} target="_blank" rel="noopener noreferrer" aria-label={`Open the screenshot from ${name}`} className="block h-72 bg-muted/60">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.image_url} alt={`Payment screenshot from ${name}`} loading="lazy" onError={() => setBroken(true)} className="size-full object-contain p-2" />
        </a>
      ) : (
        <div className="flex h-72 flex-col items-center justify-center gap-2 bg-muted/60 text-sm text-muted-foreground">
          <ImageOff className="size-6" aria-hidden /> Image not available
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2.5 border-t border-border p-4">
        {!r.matched && <p className="text-xs font-semibold text-red-700 dark:text-red-400">Unmatched: not a registered lead</p>}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-foreground">{name}</p>
            <p className="text-sm tabular-nums text-muted-foreground">{r.phone ?? 'No number'}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className={cn('text-lg leading-tight font-bold tabular-nums', r.excluded ? 'text-muted-foreground line-through' : 'text-foreground')}>{r.amount === null ? '—' : money(r.amount)}</p>
            <p className="text-xs text-muted-foreground">{time(r.received_at)}</p>
          </div>
        </div>
        <div className="mt-auto flex items-center gap-2 pt-1">
          {canEdit ? (
            <select
              aria-label={`Tag for ${name}`}
              value={value}
              disabled={busy}
              onChange={(e) => onTag(e.target.value)}
              className={cn('h-9 min-w-0 flex-1 rounded-lg border-0 px-2.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none [&>optgroup]:bg-popover [&>optgroup]:text-popover-foreground [&>option]:bg-popover [&>option]:text-popover-foreground', chip)}
            >
              {!value && <option value="">Needs a check</option>}
              {RECEIPT_TAGS.map((t) => (
                <option key={t} value={t}>
                  {TAG_LABEL[t]}
                </option>
              ))}
              <optgroup label="Do not count">
                {(Object.keys(EXCLUDED_LABEL) as Excluded[]).filter((x) => x !== 'hidden' || value === 'hidden').map((x) => (
                  <option key={x} value={x}>
                    {EXCLUDED_LABEL[x]}
                  </option>
                ))}
              </optgroup>
            </select>
          ) : (
            <span className={cn('flex-1 truncate rounded-lg px-2.5 py-1.5 text-sm font-medium', chip)}>{label}</span>
          )}
          {canEdit && (
            <Button variant="outline" size="icon" className="size-9" disabled={busy} aria-label={`Correct the amount for ${name}`} onClick={onAmount}>
              <Pencil className="size-3.5" />
            </Button>
          )}
          {onHide && (
            <Button variant="outline" size="icon" className="size-9" disabled={busy} title="Hide from the report" aria-label={`Hide the screenshot from ${name}`} onClick={onHide}>
              <EyeOff className="size-3.5" />
            </Button>
          )}
          {r.conversation_id && (
            <Link href={`/inbox?c=${r.conversation_id}`} aria-label={`Open the chat with ${name}`} className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'size-9')}>
              <WhatsAppIcon className="size-3.5" />
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}
