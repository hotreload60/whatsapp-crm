'use client';

// One contact, everything in one place: who they are, their chat, payments,
// callbacks, journeys, deals, tags, notes and the full history.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, formatDistanceToNow } from 'date-fns';
import {
  ArrowLeft, Ban, Check, CircleCheck, Copy, Headset, History, IndianRupee, LayoutTemplate, Loader2, Phone, PhoneCall, Route, StickyNote,
  Tag as TagIcon, Trophy, UserCheck, UserPlus, UserRound, UserX, Wallet, type LucideIcon,
} from 'lucide-react';
import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { AssignedCaller } from '@/components/contacts/assigned-caller';
import { EngagementBadge } from '@/components/contacts/engagement-badge';
import { TemplatePicker, type TemplateSendValues } from '@/components/inbox/template-picker';
import { PaymentLedgerSheet } from '@/components/payments/payment-ledger-sheet';
import { Button, buttonVariants } from '@/components/ui/button';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/hooks/use-auth';
import { setOptOut } from '@/lib/contacts/opt-out-client';
import type { EventKind } from '@/lib/contacts/timeline';
import { formatCurrency } from '@/lib/currency';
import { startChat } from '@/lib/inbox/new-chat';
import { cn } from '@/lib/utils';
import { contactHandle } from '@/lib/whatsapp/wa-identity';
import type { MessageTemplate } from '@/types';

import { Card, DetailsForm, Empty, Notes, TagsEditor } from './parts';
import type { Profile } from './types';

const GOOD = 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400';
const WARN = 'bg-amber-500/12 text-amber-700 dark:text-amber-400';
const BAD = 'bg-rose-500/12 text-rose-700 dark:text-rose-400';
const BLUE = 'bg-sky-500/12 text-sky-700 dark:text-sky-400';
const GREY = 'bg-muted text-muted-foreground';

const EVENT: Record<EventKind, { icon: LucideIcon; tone: string; label: string }> = {
  payment: { icon: IndianRupee, tone: GOOD, label: 'Payments' },
  callback: { icon: PhoneCall, tone: BLUE, label: 'Callbacks' },
  journey: { icon: Route, tone: 'bg-primary/12 text-primary', label: 'Journeys' },
  note: { icon: StickyNote, tone: WARN, label: 'Notes' },
  caller: { icon: Headset, tone: GREY, label: 'Caller' },
  deal: { icon: Trophy, tone: WARN, label: 'Deals' },
  lead: { icon: UserPlus, tone: GREY, label: 'Added' },
};
const RUN: Record<string, [string, string]> = { active: ['Running', GOOD], waiting: ['Running', GOOD], completed: ['Finished', BLUE], exited: ['Left', GREY], failed: ['Error', BAD] };
const CALLBACK: Record<string, [string, string]> = { new: ['To call', WARN], called: ['Called', BLUE], no_answer: ['No answer', BAD], done: ['Done', GOOD] };
const MEDIA: Record<string, string> = { image: 'Photo', video: 'Video', audio: 'Voice message', document: 'Document', template: 'Template message', sticker: 'Sticker', location: 'Location', interactive: 'Message with buttons' };

const Pill = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tone)}>{children}</span>
);
const ago = (at: string) => formatDistanceToNow(new Date(at), { addSuffix: true });
const when = (at: string) => format(new Date(at), 'd MMM yyyy, h:mm a');
const SMALL_LINK = 'text-xs font-medium text-primary hover:underline';

export function ContactProfile({ id }: { id: string }) {
  const t = useTranslations('Contacts.detailView');
  const { can, canSendMessages, defaultCurrency } = useAuth();
  const [data, setData] = useState<Profile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [only, setOnly] = useState<EventKind | null>(null);
  const [more, setMore] = useState(false);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState<'template' | 'optout' | 'chat' | null>(null);
  const [ledger, setLedger] = useState(false);

  const router = useRouter();
  const seq = useRef(0);
  /** False: could not be read again (what is on screen stays, with a message). */
  const load = useCallback(async (): Promise<boolean> => {
    const mine = ++seq.current;
    try {
      const res = await fetch(`/api/contacts/${id}/profile`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 404 ? 'not_found' : 'failed');
      if (mine !== seq.current) return true; // a newer request is on its way
      setData(json as Profile);
      setFailed(null);
      return true;
    } catch (e) {
      if (mine !== seq.current) return true;
      setFailed(e instanceof Error && e.message === 'not_found' ? 'not_found' : 'failed');
      return false;
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const back = (
    <Link href="/contacts" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" aria-hidden /> Contacts
    </Link>
  );

  if (!data || failed === 'not_found')
    return (
      <div className="space-y-4">
        {back}
        {failed ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <p className="font-medium text-foreground">{failed === 'not_found' ? 'This contact was not found' : 'Could not load this contact'}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {failed === 'not_found' ? 'It may have been deleted, or it belongs to another caller.' : 'Check your internet connection, then try again.'}
            </p>
            {failed === 'failed' && (
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          <div className="animate-pulse space-y-4" role="status" aria-label="Loading">
            <div className="h-44 rounded-2xl bg-muted" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-muted" />)}</div>
            <div className="h-80 rounded-2xl bg-muted" />
          </div>
        )}
      </div>
    );

  const { contact, chat, journeys, callbacks, payments, deals } = data;
  const has = (name: string) => data.tags.some((x) => x.name.toLowerCase() === name);
  const unsubscribed = has('unsubscribe');
  const canEdit = canSendMessages && can('contacts', 'edit');
  const canPay = canSendMessages && can('payments', 'edit');
  const handle = contactHandle(contact);
  const digits = (contact.phone ?? '').replace(/\D/g, '');
  const name = contact.name || handle || t('unnamed');
  const initials = name.split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2);
  const money = (n: number) => formatCurrency(n, payments?.currency ?? defaultCurrency);
  const running = journeys?.filter((j) => j.status === 'active' || j.status === 'waiting') ?? [];
  const open = callbacks?.filter((c) => c.status !== 'done') ?? [];
  const conv = chat?.conversation ?? null;
  const lastIn = conv?.last_customer_message_at ?? null;
  const share = payments?.plan && payments.plan.total_price > 0 ? Math.min(100, Math.round((payments.paid / payments.plan.total_price) * 100)) : null;
  const kinds = (Object.keys(EVENT) as EventKind[]).filter((k) => k !== 'lead' && data.timeline.some((e) => e.kind === k));
  // The picked kind may be gone (its last note was deleted).
  const shown = only && kinds.length > 1 && kinds.includes(only) ? only : null;
  const events = data.timeline.filter((e) => !shown || e.kind === shown);

  async function toggleOptOut() {
    if (!unsubscribed && !(await confirmDialog({ title: `Stop bulk messages to ${name}?`, description: 'They will no longer get broadcasts and journey messages. You can undo this here.', confirmLabel: 'Mark unsubscribed' }))) return;
    setBusy('optout');
    try {
      await setOptOut(id, unsubscribed ? 'resubscribe' : 'opt_out');
      toast.success(unsubscribed ? 'Subscribed again' : 'Marked as unsubscribed');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('toastUpdateFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function openNewChat() {
    setBusy('chat');
    try {
      router.push(`/inbox?c=${await startChat({ contact_id: id }, 'Could not open the chat. Please try again.')}`);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(null);
    }
  }

  async function sendTemplate(template: MessageTemplate, values: TemplateSendValues) {
    setBusy('template');
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // No conversation_id: the route finds or makes the chat of this contact.
        body: JSON.stringify({
          contact_id: id,
          message_type: 'template',
          template_name: template.name,
          template_language: template.language,
          template_message_params: { body: values.body, headerText: values.headerText, headerMediaUrl: values.headerMediaUrl, buttonParams: values.buttonParams },
          template_params: values.body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(t('toastTemplateFailed', { reason: json?.error || `HTTP ${res.status}` }));
        if (json?.message_id) await load(); // it is in the chat now, as failed
        return;
      }
      toast.success(t('toastTemplateSent', { name: template.name }));
      await load();
    } catch (e) {
      toast.error(t('toastTemplateFailed', { reason: e instanceof Error ? e.message : t('networkError') }));
    } finally {
      setBusy(null);
    }
  }

  const tiles: { label: string; value: string; sub: string; icon: LucideIcon; tone: string }[] = [];
  if (payments) {
    const settled = payments.plan && payments.balance === 0;
    tiles.push({
      label: 'Paid',
      value: money(payments.paid),
      sub: settled ? 'Fully paid' : payments.balance ? `${money(payments.balance)} still due` : payments.plan ? '' : 'No price set',
      icon: Wallet,
      tone: settled ? GOOD : payments.balance && payments.paid ? WARN : GREY,
    });
  }
  if (chat)
    tiles.push({
      label: 'Last message from them',
      value: lastIn ? ago(lastIn) : 'Never',
      sub: conv?.unread_count ? `${conv.unread_count} unread` : lastIn && new Date().getTime() - Date.parse(lastIn) < 864e5 ? 'You can reply freely now' : 'Only a template can be sent',
      icon: WhatsAppIcon,
      tone: conv?.unread_count ? WARN : BLUE,
    });
  if (callbacks)
    tiles.push({ label: 'Callbacks', value: String(callbacks.length), sub: open.length ? `${open.length} still open` : callbacks.length ? 'All handled' : 'Never asked', icon: PhoneCall, tone: open.length ? WARN : GREY });
  if (journeys) tiles.push({ label: 'Journey', value: running[0]?.name ?? 'None running', sub: journeys.length ? `${journeys.length} in total` : 'Never in one', icon: Route, tone: running.length ? GOOD : GREY });

  return (
    <div className="space-y-4">
      {back}
      {failed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-foreground">
          This page may be out of date. It could not be refreshed.
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}

      {/* Who */}
      <header className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-primary/10" aria-hidden />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex size-20 shrink-0 items-center justify-center rounded-3xl bg-primary text-2xl font-semibold text-primary-foreground shadow-md ring-4 ring-card" aria-hidden>
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="min-w-0 text-2xl font-bold break-words text-foreground">{name}</h1>
                {payments?.customerSince && (
                  <Pill tone={GOOD}>
                    <CircleCheck className="size-3" aria-hidden /> Customer
                  </Pill>
                )}
                {unsubscribed && (
                  <Pill tone={BAD}>
                    <Ban className="size-3" aria-hidden /> Unsubscribed
                  </Pill>
                )}
                {has('not_on_whatsapp') && (
                  <Pill tone={BAD}>
                    <Ban className="size-3" aria-hidden /> Not on WhatsApp, call only
                  </Pill>
                )}
                <EngagementBadge contact={contact} showScore />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {handle && <CopyText text={handle} />}
                {contact.email && <span className="break-all">{contact.email}</span>}
                <span>Added {format(new Date(contact.created_at), 'd MMM yyyy')}</span>
              </div>
              <AssignedCaller contactId={id} callerId={contact.assigned_caller_id} onChanged={() => void load()} className="mt-2.5 max-w-xs" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {digits && (
              <a href={`tel:+${digits}`} className={cn(buttonVariants({ variant: 'outline' }), 'border-border')}>
                <Phone className="size-4" aria-hidden /> Call
              </a>
            )}
            {conv && (
              <Link href={`/inbox?c=${conv.id}`} className={cn(buttonVariants({ variant: 'outline' }), 'border-border')}>
                <WhatsAppIcon className="size-4" aria-hidden /> Open chat
              </Link>
            )}
            {chat && !conv && handle && canSendMessages && can('inbox', 'edit') && (
              <Button variant="outline" disabled={busy === 'chat'} onClick={() => void openNewChat()}>
                {busy === 'chat' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <WhatsAppIcon className="size-4" aria-hidden />} Start chat
              </Button>
            )}
            {payments && canPay && (
              <Button variant="outline" onClick={() => setLedger(true)}>
                <Wallet className="size-4" aria-hidden /> Record payment
              </Button>
            )}
            {canSendMessages && can('inbox', 'edit') && (
              <Button onClick={() => setPicker(true)} disabled={busy === 'template'}>
                {busy === 'template' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LayoutTemplate className="size-4" aria-hidden />}
                {t('sendTemplateBtn')}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* At a glance */}
      {tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((x) => (
            <div key={x.label} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs text-muted-foreground">{x.label}</p>
                <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', x.tone)}>
                  <x.icon className="size-3.5" aria-hidden />
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-lg leading-tight font-semibold text-foreground">{x.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{x.sub}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          {payments && (
            <Card
              title="Payments"
              icon={Wallet}
              action={
                <button type="button" className={SMALL_LINK} onClick={() => setLedger(true)}>
                  See all payments
                </button>
              }
            >
              {payments.plan ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="text-foreground">
                      <b className="text-base font-semibold tabular-nums">{money(payments.paid)}</b> of <span className="tabular-nums">{money(payments.plan.total_price)}</span>
                    </span>
                    <Pill tone={payments.balance === 0 ? GOOD : WARN}>{payments.balance === 0 ? 'Fully paid' : `${money(payments.balance ?? 0)} due`}</Pill>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Paid so far" aria-valuenow={share ?? 0} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${share ?? 0}%` }} />
                  </div>
                </>
              ) : (
                <Empty>{payments.paid ? `${money(payments.paid)} received. The full price is not set yet.` : 'Nothing paid yet and no price set.'}</Empty>
              )}
            </Card>
          )}

          {chat && (
            <Card
              title="Latest messages"
              icon={WhatsAppIcon}
              action={
                conv && (
                  <Link href={`/inbox?c=${conv.id}`} className={SMALL_LINK}>
                    Open chat
                  </Link>
                )
              }
            >
              {chat.messages.length === 0 ? (
                <Empty>No messages yet. Send a template to start the chat.</Empty>
              ) : (
                <ul className="space-y-2">
                  {chat.messages.map((m) => {
                    const theirs = m.sender_type === 'customer';
                    return (
                      <li key={m.id} className={cn('flex', !theirs && 'justify-end')}>
                        <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2', theirs ? 'rounded-bl-md bg-muted' : 'rounded-br-md bg-primary/12')}>
                          <p className="line-clamp-4 text-sm break-words whitespace-pre-wrap text-foreground">{m.content_text || MEDIA[m.content_type] || 'Message'}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {theirs ? '' : m.status === 'failed' ? 'Not delivered · ' : m.status === 'read' ? 'Read · ' : ''}
                            {format(new Date(m.created_at), 'd MMM, h:mm a')}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}

          <Card title="History" icon={History}>
            {kinds.length > 1 && (
              <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Show only">
                {[null, ...kinds].map((k) => (
                  <button
                    key={k ?? 'all'}
                    type="button"
                    aria-pressed={shown === k}
                    onClick={() => setOnly(k)}
                    className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', shown === k ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted')}
                  >
                    {k ? EVENT[k].label : 'Everything'}
                  </button>
                ))}
              </div>
            )}
            <ol className="relative space-y-4 before:absolute before:top-3 before:bottom-3 before:left-4 before:w-px before:bg-border">
              {(more ? events : events.slice(0, 12)).map((e, i) => {
                const v = EVENT[e.kind];
                return (
                  <li key={`${e.at}-${i}`} className="relative flex gap-3">
                    <span className="z-10 flex size-8 shrink-0 rounded-full bg-card ring-4 ring-card">
                      <span className={cn('flex size-8 items-center justify-center rounded-full', v.tone)}>
                        <v.icon className="size-3.5" aria-hidden />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-sm font-medium break-words text-foreground">{e.title}</p>
                      {e.detail && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-muted-foreground">{e.detail}</p>}
                      <p className="mt-0.5 text-xs text-muted-foreground" title={ago(e.at)}>
                        {when(e.at)}
                        {e.actor ? ` · ${e.actor}` : ''}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {events.length > 12 && (
              <Button variant="outline" size="sm" className="mt-4 w-full" onClick={() => setMore((x) => !x)}>
                {more ? 'Show less' : `Show all ${events.length}`}
              </Button>
            )}
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card title="Details" icon={UserRound}>
            <DetailsForm data={data} canEdit={canEdit} onChanged={load} />
          </Card>
          <Card title="Tags" icon={TagIcon}>
            <TagsEditor data={data} canEdit={canEdit} onChanged={load} />
          </Card>
          <Card title="Notes" icon={StickyNote}>
            <Notes data={data} canEdit={canEdit} onChanged={load} />
          </Card>
          {!!callbacks?.length && (
            <Card title="Callbacks" icon={PhoneCall} action={<Link href="/callbacks" className={SMALL_LINK}>Open Callbacks</Link>}>
              <ul className="space-y-3">
                {callbacks.slice(0, 5).map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm break-words text-foreground">{c.source || 'Callback request'}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.scheduled_for && c.status !== 'done' ? `Call at ${when(c.scheduled_for)}` : when(c.requested_at)}
                        {c.no_answer_count ? ` · ${c.no_answer_count} not answered` : ''}
                      </p>
                    </div>
                    <Pill tone={CALLBACK[c.status]?.[1] ?? GREY}>{CALLBACK[c.status]?.[0] ?? c.status}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!!journeys?.length && (
            <Card title="Journeys" icon={Route}>
              <ul className="space-y-3">
                {journeys.slice(0, 5).map((j) => (
                  <li key={j.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm break-words text-foreground">{j.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(j.status === 'active' || j.status === 'waiting') && j.next_run_at ? `Next step ${when(j.next_run_at)}` : `Started ${when(j.entered_at)}`}
                      </p>
                    </div>
                    <Pill tone={RUN[j.status]?.[1] ?? GREY}>{RUN[j.status]?.[0] ?? j.status}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!!deals?.length && (
            <Card title="Deals" icon={Trophy} action={<Link href="/pipelines" className={SMALL_LINK}>Open Pipelines</Link>}>
              <ul className="space-y-3">
                {deals.map((d) => (
                  <li key={d.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm break-words text-foreground">{d.title}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(Number(d.value) || 0, d.currency || defaultCurrency)}</p>
                    </div>
                    <Pill tone={d.status === 'won' ? GOOD : d.status === 'lost' ? BAD : GREY}>{d.status === 'won' ? 'Won' : d.status === 'lost' ? 'Lost' : (d.stage?.name ?? 'Open')}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {canEdit && (
            <Button variant="outline" className="w-full" onClick={() => void toggleOptOut()} disabled={busy === 'optout'}>
              {busy === 'optout' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : unsubscribed ? <UserCheck className="size-4" aria-hidden /> : <UserX className="size-4" aria-hidden />}
              {unsubscribed ? 'Subscribe again' : 'Mark unsubscribed'}
            </Button>
          )}
        </aside>
      </div>

      <TemplatePicker contactId={id} open={picker} onOpenChange={setPicker} onSelect={sendTemplate} />
      {payments && (
        <PaymentLedgerSheet contactId={ledger ? id : null} canEdit={canPay} canDelete={payments.canDelete} onClose={() => setLedger(false)} onChanged={() => void load()} />
      )}
    </div>
  );
}

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy"
      className="inline-flex items-center gap-1.5 font-medium text-foreground tabular-nums hover:text-primary"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          },
          () => toast.error('Could not copy'),
        )
      }
    >
      {text}
      {copied ? <Check className="size-3.5 text-emerald-600" aria-label="Copied" /> : <Copy className="size-3.5 text-muted-foreground" aria-hidden />}
    </button>
  );
}
