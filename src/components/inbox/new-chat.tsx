'use client';

// Inbox → New chat, like WhatsApp Web: takes the place of the chat list.
// Pick a contact or type a new number; the chat opens on the right.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Loader2, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import { SearchNote } from '@/components/search/search-note';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/use-auth';
import { DEFAULT_COUNTRY_CODE, joinPhone, startChat, typedNumber } from '@/lib/inbox/new-chat';
import { applyContactSearch, resolveContactSearch, searchNote, tagEmbed } from '@/lib/search/contacts';
import type { SearchNote as Note } from '@/lib/search/smart';
import { createClient } from '@/lib/supabase/client';

const LIMIT = 50;

interface Person {
  id: string;
  name: string | null;
  phone: string | null;
}
interface Found {
  key: string;
  people: Person[];
  note: Note;
  failed: boolean;
}

const FIELD = 'wa-header rounded-lg border-transparent text-sm text-foreground placeholder-muted-foreground focus:border-[#00a884]/50';

export function NewChat({ onClose, onOpened }: { onClose: () => void; onOpened: (conversationId: string) => void }) {
  const t = useTranslations('Inbox.newChat');
  const { accountId } = useAuth();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState(DEFAULT_COUNTRY_CODE);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');

  const q = search.trim();
  const key = `${accountId}|${attempt}|${q}`;
  useEffect(() => {
    if (!accountId) return;
    let stale = false;
    const id = window.setTimeout(
      async () => {
        const db = createClient();
        let next: Found = { key, people: [], note: null, failed: true };
        try {
          const s = q ? await resolveContactSearch(db, accountId, q) : null;
          const list = applyContactSearch(db.from('contacts').select(`id, name, phone${tagEmbed(s)}`).eq('account_id', accountId).not('phone', 'is', null), s);
          const { data, error } = await (q ? list.order('name') : list.order('created_at', { ascending: false })).limit(LIMIT);
          if (!error) next = { key, people: data as unknown as Person[], note: searchNote(s), failed: false };
        } catch (err) {
          console.error('[new chat] contact search failed:', err);
        }
        if (!stale) setFound(next);
      },
      q ? 300 : 0,
    );
    return () => {
      stale = true;
      window.clearTimeout(id);
    };
  }, [accountId, key, q]);

  async function open(id: string, who: Parameters<typeof startChat>[0]) {
    if (busy) return;
    setBusy(id);
    try {
      onOpened(await startChat(who, t('failed')));
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(null);
    }
  }

  function openForm(prefill: string) {
    setNumber(prefill);
    setAdding(true);
  }

  const typed = typedNumber(q);
  const digits = joinPhone(code, number);
  const current = found?.key === key ? found : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-2 pt-3">
        <Button variant="ghost" size="icon" aria-label={t('back')} onClick={adding ? () => setAdding(false) : onClose}>
          <ArrowLeft className="size-5" />
        </Button>
        <h2 className="text-base font-semibold text-foreground">{adding ? t('newNumber') : t('title')}</h2>
      </div>

      {adding ? (
        <form
          className="space-y-4 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (digits) void open('new', { phone: digits, name: name.trim() });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="nc-number">{t('number')}</Label>
            <div className="flex gap-2">
              <div className="relative w-20 shrink-0">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>
                  +
                </span>
                <Input aria-label={t('code')} inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${FIELD} pl-6`} />
              </div>
              <Input id="nc-number" autoFocus type="tel" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="98765 43210" className={FIELD} />
            </div>
            <p className={`text-xs ${number.replace(/\D/g, '').length >= 10 && !digits ? 'text-destructive' : 'text-muted-foreground'}`}>{t('numberHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nc-name">{t('name')}</Label>
            <Input id="nc-name" autoComplete="off" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
          </div>
          <Button type="submit" disabled={!digits || !!busy} className="w-full bg-[#008069] text-white hover:bg-[#006e5a]">
            {busy && <Loader2 className="size-4 animate-spin" />}
            {t('start')}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">{t('templateNote')}</p>
        </form>
      ) : (
        <>
          <div className="space-y-2 border-b border-border p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('search')} aria-label={t('search')} className={`${FIELD} pl-9`} />
            </div>
            <SearchNote note={current?.note ?? null} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={!current}>
            <button type="button" onClick={() => openForm(typed ?? '')} className="wa-row flex w-full items-center gap-3 border-b border-border/50 px-3 py-2.5 text-left">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white">
                <UserPlus className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 truncate text-[15px] text-foreground">{typed ? t('messageNumber', { number: typed }) : t('newNumber')}</span>
            </button>
            {current?.people.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!!busy}
                onClick={() => void open(p.id, { contact_id: p.id })}
                className="wa-row flex w-full items-center gap-3 border-b border-border/50 px-3 py-2.5 text-left disabled:opacity-60"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-base font-medium text-foreground" aria-hidden>
                  {busy === p.id ? <Loader2 className="size-4 animate-spin" /> : (p.name || p.phone || '?').charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] text-foreground">{p.name || p.phone}</span>
                  {p.name && <span className="block truncate text-[13px] text-muted-foreground">{p.phone}</span>}
                </span>
              </button>
            ))}
            {!current && (
              <div role="status" aria-label={t('loading')} className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            )}
            {current?.failed && (
              <div role="alert" className="flex flex-col items-center gap-2 px-4 py-6 text-center text-sm text-muted-foreground">
                {t('loadFailed')}
                <Button variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>
                  {t('tryAgain')}
                </Button>
              </div>
            )}
            {current && !current.failed && !current.people.length && <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t('nobody')}</p>}
            {current?.people.length === LIMIT && <p className="px-4 py-4 text-center text-xs text-muted-foreground">{t('more')}</p>}
          </div>
        </>
      )}
    </div>
  );
}
