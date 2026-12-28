'use client';

// The editable cards of the contact page: details, extra fields, tags, notes.

import { useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { Check, Loader2, Plus, Save, Search, Trash2, X, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/use-auth';
import { isUniqueViolation } from '@/lib/contacts/dedupe';
import { planCustomValueWrites } from '@/lib/contacts/custom-value-writes';
import { addContactTag, deleteContactTag } from '@/lib/contacts/tag-api';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { parseInternationalPhone } from '@/lib/whatsapp/phone-utils';

import type { Profile } from './types';

export function Card({ title, icon: Icon, action, children, className }: { title: string; icon: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5', className)}>
      <div className="mb-3.5 flex min-h-7 items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon className="size-4 text-primary" aria-hidden /> {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-muted/50 px-3 py-4 text-center text-sm text-muted-foreground">{children}</p>;

interface EditProps {
  data: Profile;
  canEdit: boolean;
  /** Reads the page again; false when that failed. */
  onChanged: () => Promise<boolean>;
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block space-y-1.5">
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
    {children}
  </label>
);

export function DetailsForm({ data, canEdit, onChanged }: EditProps) {
  const t = useTranslations('Contacts.detailView');
  const c = data.contact;
  const saved = { name: c.name ?? '', phone: c.phone ?? '', email: c.email ?? '', company: c.company ?? '' };
  const savedFields = Object.fromEntries(data.fields.map((f) => [f.id, f.value]));
  // Only what was typed; everything else follows the saved contact.
  const [typed, setTyped] = useState<Partial<typeof saved>>({});
  const [typedFields, setTypedFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const form = { ...saved, ...typed };
  const contactChanged = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => form[k].trim() !== saved[k].trim());
  const fieldChanges = Object.fromEntries(Object.entries(typedFields).filter(([id, v]) => v !== savedFields[id]));
  const changed = contactChanged || Object.keys(fieldChanges).length > 0;

  async function save() {
    const phoneChanged = form.phone.trim() !== saved.phone.trim();
    if (phoneChanged && !form.phone.trim()) return void toast.error(t('toastPhoneRequired'));
    // A changed number must start with + and a country code; an unchanged one never blocks the other fields.
    if (phoneChanged && !parseInternationalPhone(form.phone)) return void toast.error(t('toastPhoneNeedsCountryCode'));
    setSaving(true);
    const db = createClient();
    let contactSaved = false;
    try {
      if (contactChanged) {
        const { data: hit, error } = await db
          .from('contacts')
          .update({
            name: form.name.trim() || null,
            ...(phoneChanged ? { phone: form.phone.trim() } : {}),
            email: form.email.trim() || null,
            company: form.company.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', c.id)
          .select('id');
        if (isUniqueViolation(error)) throw new Error('Another contact already has this phone number.');
        if (error || !hit?.length) throw new Error(t('toastUpdateFailed'));
        contactSaved = true;
      }
      const { upserts, clearedFieldIds } = planCustomValueWrites(c.id, fieldChanges);
      if (upserts.length) {
        const { error } = await db.from('contact_custom_values').upsert(upserts, { onConflict: 'contact_id,custom_field_id' });
        if (error) throw new Error(t('toastCustomFieldsFailed'));
      }
      if (clearedFieldIds.length) {
        const { error } = await db.from('contact_custom_values').delete().eq('contact_id', c.id).in('custom_field_id', clearedFieldIds);
        if (error) throw new Error(t('toastCustomFieldsFailed'));
      }
      // Not read again: keep what was typed on screen, it is saved.
      if (await onChanged()) {
        setTyped({});
        setTypedFields({});
      }
      toast.success(t('toastUpdated'));
    } catch (e) {
      if (contactSaved) await onChanged(); // the first half is saved: show it
      toast.error(e instanceof Error ? e.message : t('toastUpdateFailed'));
    } finally {
      setSaving(false);
    }
  }

  const input = (k: keyof typeof saved, type = 'text') => (
    <Input type={type} value={form[k]} disabled={!canEdit || saving} placeholder="Not added" onChange={(e) => setTyped((x) => ({ ...x, [k]: e.target.value }))} className="h-9" />
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && !saving) void save();
      }}
    >
      <Field label={t('name')}>{input('name')}</Field>
      <Field label={t('phone')}>{input('phone', 'tel')}</Field>
      <Field label={t('email')}>{input('email', 'email')}</Field>
      <Field label={t('company')}>{input('company')}</Field>
      {data.fields.map((f) => (
        <Field key={f.id} label={f.name}>
          <Input
            value={typedFields[f.id] ?? f.value}
            disabled={!canEdit || saving}
            placeholder="Not added"
            onChange={(e) => setTypedFields((x) => ({ ...x, [f.id]: e.target.value }))}
            className="h-9"
          />
        </Field>
      ))}
      {changed && (
        <div className="flex gap-2 pt-1">
          <Button type="submit" disabled={saving} className="flex-1">
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
            {t('saveChangesBtn')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              setTyped({});
              setTypedFields({});
            }}
          >
            Undo
          </Button>
        </div>
      )}
    </form>
  );
}

export function TagsEditor({ data, canEdit, onChanged }: EditProps) {
  const [all, setAll] = useState<Profile['tags'] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { accountId } = useAuth();
  const has = new Set(data.tags.map((t) => t.id));

  async function loadAll(open: boolean) {
    if (!open || all || !accountId) return;
    const { data: rows, error } = await createClient().from('tags').select('id, name, color').eq('account_id', accountId).order('name');
    if (error) toast.error('Could not load the tags');
    else setAll(rows as Profile['tags']);
  }
  async function toggle(id: string) {
    setBusy(id);
    try {
      await (has.has(id) ? deleteContactTag(data.contact.id, id) : addContactTag(data.contact.id, id));
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change the tag');
    } finally {
      setBusy(null);
    }
  }
  const shown = (all ?? []).filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {data.tags.map((t) => (
        <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 py-1 pr-1.5 pl-2.5 text-xs font-medium text-foreground">
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
          {t.name}
          {canEdit ? (
            <button type="button" aria-label={`Remove tag ${t.name}`} disabled={!!busy} onClick={() => void toggle(t.id)} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
              {busy === t.id ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <X className="size-3" aria-hidden />}
            </button>
          ) : (
            <span className="w-0.5" />
          )}
        </span>
      ))}
      {data.tags.length === 0 && !canEdit && <Empty>No tags yet.</Empty>}
      {canEdit && (
        <Popover onOpenChange={(open) => void loadAll(open)}>
          <PopoverTrigger render={<Button size="sm" variant="outline" className="h-7 rounded-full border-dashed text-xs" />}>
            <Plus className="size-3" aria-hidden /> Add tag
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="relative">
              <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Find a tag" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a tag" className="h-8 pl-8" />
            </div>
            <div className="mt-1.5 max-h-60 overflow-y-auto">
              {!all ? (
                <Loader2 className="mx-auto my-4 size-4 animate-spin text-muted-foreground" aria-label="Loading" />
              ) : shown.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-muted-foreground">No tag with this name. New tags are made in Settings.</p>
              ) : (
                shown.map((t) => (
                  <button key={t.id} type="button" disabled={!!busy} onClick={() => void toggle(t.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-foreground hover:bg-muted disabled:opacity-60">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                    {busy === t.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : has.has(t.id) && <Check className="size-3.5 text-primary" aria-label="Added" />}
                  </button>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

export function Notes({ data, canEdit, onChanged }: EditProps) {
  const t = useTranslations('Contacts.detailView');
  const { user, accountId } = useAuth();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  async function add() {
    if (!user || !accountId) return void toast.error(t('toastNotAuthenticated'));
    setSaving(true);
    const { error } = await createClient().from('contact_notes').insert({ contact_id: data.contact.id, account_id: accountId, user_id: user.id, note_text: text.trim() });
    if (error) toast.error(t('toastNoteAddFailed'));
    else {
      setText('');
      toast.success(t('toastNoteAdded'));
      await onChanged();
    }
    setSaving(false);
  }
  async function remove(id: string) {
    if (!(await confirmDialog({ title: 'Delete this note?', description: 'It cannot be brought back.', confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await createClient().from('contact_notes').delete().eq('id', id);
    if (error) return void toast.error(t('toastNoteDeleteFailed'));
    toast.success(t('toastNoteDeleted'));
    await onChanged();
  }

  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="space-y-2">
          <Textarea aria-label={t('notesTab.placeholder')} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('notesTab.placeholder')} className="min-h-16 resize-none text-sm" />
          {text.trim() && (
            <Button size="sm" onClick={() => void add()} disabled={saving}>
              {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />} {t('notesTab.save')}
            </Button>
          )}
        </div>
      )}
      {data.notes.length === 0 ? (
        !canEdit && <Empty>{t('notesTab.noNotes')}</Empty>
      ) : (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {data.notes.map((n) => (
            <li key={n.id} className="rounded-xl bg-muted/50 p-3">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 text-sm break-words whitespace-pre-wrap text-foreground">{n.text}</p>
                {canEdit && (
                  <button type="button" aria-label="Delete note" onClick={() => void remove(n.id)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive">
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {n.by ? `${n.by} · ` : ''}
                {format(new Date(n.at), 'd MMM yyyy, h:mm a')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
