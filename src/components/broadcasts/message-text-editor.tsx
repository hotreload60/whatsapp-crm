'use client';

// The box where an admin writes the text of a broadcast variable:
// formatting, emoji, and contact details inside the text.

import { useRef } from 'react';
import { Bold, Italic, Smile, Strikethrough, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { CONTACT_FIELDS } from '@/lib/broadcast-text';

const EMOJI = [
  '😊', '😀', '😍', '🥳', '🤗', '😎', '👋', '🙏', '👍', '👏', '💪', '🤝',
  '❤️', '💚', '✨', '⭐', '🔥', '🎉', '🎁', '🎊', '✅', '❗', '⏰', '📅',
  '📞', '💬', '📍', '🚚', '🛒', '💰', '🏷️', '🍽️', '🥗', '🍱', '☕', '🌿',
];

const TOOL =
  'flex h-8 items-center justify-center gap-1.5 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground';

export function MessageTextEditor({
  id,
  value,
  onChange,
  customFields,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  customFields: { id: string; field_name: string }[];
}) {
  const t = useTranslations('Broadcasts.wizard.personalize');
  const ref = useRef<HTMLTextAreaElement>(null);
  // Opening a menu moves the focus, so the place to insert is remembered.
  const place = useRef<[number, number] | null>(null);
  const remember = () => {
    const el = ref.current;
    if (el) place.current = [el.selectionStart, el.selectionEnd];
  };

  function put(before: string, after = '') {
    if (document.activeElement === ref.current) remember();
    const [start, end] = place.current ?? [value.length, value.length];
    const chosen = value.slice(start, end);
    onChange(value.slice(0, start) + before + chosen + after + value.slice(end));
    const from = start + before.length;
    place.current = [from, from + chosen.length];
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(from, from + chosen.length);
    });
  }

  const formats = [
    { marker: '*', icon: Bold, label: t('bold') },
    { marker: '_', icon: Italic, label: t('italic') },
    { marker: '~', icon: Strikethrough, label: t('strike') },
  ];

  return (
    <div className="rounded-lg border border-border bg-muted focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border p-1">
        {formats.map(({ marker, icon: Icon, label }) => (
          <button key={marker} type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => put(marker, marker)} className={TOOL}>
            <Icon className="size-4" />
          </button>
        ))}
        <Popover>
          <PopoverTrigger render={<button type="button" title={t('emoji')} aria-label={t('emoji')} className={TOOL} />}>
            <Smile className="size-4" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto">
            <div className="grid grid-cols-9 gap-0.5">
              {EMOJI.map((e) => (
                <button key={e} type="button" aria-label={e} onClick={() => put(e)} className="flex size-8 items-center justify-center rounded text-lg hover:bg-muted">{e}</button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger render={<button type="button" className={TOOL} />}>
            <UserPlus className="size-4" /> {t('insertDetail')}
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-72 w-60 gap-0.5 overflow-y-auto p-1">
            {CONTACT_FIELDS.map((f) => (
              <button key={f} type="button" onClick={() => put(`{{${f}}}`)} className="rounded px-2 py-1.5 text-left text-sm hover:bg-muted">{t(`fieldMap.${f}`)}</button>
            ))}
            {customFields.map((f) => (
              <button key={f.id} type="button" onClick={() => put(`{{${f.field_name.trim()}}}`)} className="rounded px-2 py-1.5 text-left text-sm hover:bg-muted">{f.field_name}</button>
            ))}
          </PopoverContent>
        </Popover>
      </div>
      <Textarea
        id={id}
        ref={ref}
        value={value}
        rows={5}
        onChange={(e) => {
          onChange(e.target.value);
          remember();
        }}
        onSelect={remember}
        onBlur={remember}
        placeholder={t('writeMessage')}
        className="max-h-80 min-h-32 resize-y rounded-t-none border-0 bg-transparent leading-relaxed focus-visible:ring-0 dark:bg-transparent"
      />
    </div>
  );
}
