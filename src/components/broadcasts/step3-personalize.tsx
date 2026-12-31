'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Contact, CustomField, MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Eye, FilePlus2, ImageIcon, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { MediaUploadButton } from '@/components/media-upload-button';
import { TemplatePreview } from '@/components/settings/template-preview';
import {
  CONTACT_FIELDS,
  cleanTemplateValue,
  draftFromMessage,
  fieldsInText,
  losesLineBreaks,
  resolveMapping,
  storeTemplateDraft,
  unknownFields,
  type VariableMapping,
} from '@/lib/broadcast-text';
import { TEMPLATE_LIMITS } from '@/lib/whatsapp/template-validators';
import { MessageTextEditor } from './message-text-editor';
import { extractTemplateVariables } from '@/lib/whatsapp/template-validators';

type VariableType = VariableMapping['type'];

interface Step3Props {
  template: MessageTemplate;
  variables: Record<string, VariableMapping>;
  onUpdate: (variables: Record<string, VariableMapping>) => void;
  /** Media URL for an IMAGE/VIDEO/DOCUMENT header, when the template has one. */
  headerMediaUrl: string;
  onHeaderMediaUrlChange: (url: string) => void;
  onNext: () => void;
  onBack: () => void;
}

const MEDIA_HEADER_TYPES = ['image', 'video', 'document'] as const;
type MediaHeaderType = (typeof MEDIA_HEADER_TYPES)[number];

function isMediaHeaderType(value: unknown): value is MediaHeaderType {
  return MEDIA_HEADER_TYPES.includes(value as MediaHeaderType);
}

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const SAMPLE_CONTACT: Contact = {
  id: 'sample',
  user_id: '',
  account_id: '',
  name: 'John Doe',
  phone: '+1234567890',
  email: 'john@example.com',
  company: 'Acme Corp',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const TYPE_LABEL = { static: 'typeStatic', field: 'typeContact', custom_field: 'typeCustom' } as const;

export interface PlaceholderInfo {
  key: string;
  placeholder: string;
  scope: 'body' | 'card_body' | 'card_button';
  label: string;
  cardIndex?: number;
  buttonIndex?: number;
}

export function Step3Personalize({
  template,
  variables,
  onUpdate,
  headerMediaUrl,
  onHeaderMediaUrlChange,
  onNext,
  onBack,
}: Step3Props) {
  const t = useTranslations('Broadcasts.wizard');
  const [uploading, setUploading] = useState(false);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [loadingFields, setLoadingFields] = useState(true);
  const [people, setPeople] = useState<{ contact: Contact; custom: Map<string, string> }[]>([]);
  const [shown, setShown] = useState(0);
  const [loadingPreview, setLoadingPreview] = useState(true);

  // Load user's custom fields + the latest contacts to look through in
  // the live preview. Fall back to sample data if no contacts exist yet.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const [fieldsRes, contactRes] = await Promise.all([
        supabase.from('custom_fields').select('*').order('field_name'),
        supabase
          .from('contacts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10),
      ]);
      if (cancelled) return;

      setCustomFields(fieldsRes.data ?? []);
      setLoadingFields(false);

      const contacts = (contactRes.data ?? []) as Contact[];
      const values = new Map(contacts.map((c) => [c.id, new Map<string, string>()]));
      if (contacts.length) {
        const { data } = await supabase
          .from('contact_custom_values')
          .select('contact_id, custom_field_id, value')
          .in('contact_id', contacts.map((c) => c.id));
        if (cancelled) return;
        for (const row of data ?? []) values.get(row.contact_id)?.set(row.custom_field_id, row.value ?? '');
      }
      setPeople(contacts.map((contact) => ({ contact, custom: values.get(contact.id)! })));
      setLoadingPreview(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const placeholderInfos = useMemo<PlaceholderInfo[]>(() => {
    const list: PlaceholderInfo[] = [];

    // Top-level body_text — positional {{1}} or named {{customer_name}}.
    if (template.body_text) {
      const isCarousel =
        template.template_type === 'carousel' || Boolean(template.carousel?.length);
      for (const key of extractTemplateVariables(template.body_text)) {
        list.push({
          key: isCarousel ? `body_${key}` : key,
          placeholder: `{{${key}}}`,
          scope: 'body',
          label: isCarousel ? `Top Message Body — {{${key}}}` : `{{${key}}}`,
        });
      }
    }

    // Carousel cards
    if (template.carousel && Array.isArray(template.carousel)) {
      template.carousel.forEach((card, cardIdx) => {
        // Card body text variables
        if (card.body_text) {
          const matches = card.body_text.matchAll(/\{\{(\d+)\}\}/g);
          const seen = new Set<number>();
          for (const m of matches) {
            const num = Number(m[1]);
            if (Number.isFinite(num) && !seen.has(num)) {
              seen.add(num);
              list.push({
                key: `card_${cardIdx}_body_${num}`,
                placeholder: `{{${num}}}`,
                scope: 'card_body',
                label: `Card ${cardIdx + 1} — Body {{${num}}}`,
                cardIndex: cardIdx,
              });
            }
          }
        }

        // Card button URL variables
        if (card.buttons) {
          card.buttons.forEach((btn, btnIdx) => {
            if ('url' in btn && btn.url) {
              const matches = btn.url.matchAll(/\{\{(\d+)\}\}/g);
              const seen = new Set<number>();
              for (const m of matches) {
                const num = Number(m[1]);
                if (Number.isFinite(num) && !seen.has(num)) {
                  seen.add(num);
                  list.push({
                    key: `card_${cardIdx}_btn_${btnIdx}_${num}`,
                    placeholder: `{{${num}}}`,
                    scope: 'card_button',
                    label: `Card ${cardIdx + 1} — Button "${btn.text}" URL {{${num}}}`,
                    cardIndex: cardIdx,
                    buttonIndex: btnIdx,
                  });
                }
              }
            }
          });
        }
      });
    }

    return list;
  }, [template]);

  // Templates with an IMAGE/VIDEO/DOCUMENT header need a media URL at
  // send time — Meta requires the media component on every delivery and
  // rejects the broadcast without it. The field is hidden for text-only
  // headers.
  const mediaHeaderType = isMediaHeaderType(template.header_type)
    ? template.header_type
    : null;

  // Seed the field with the template's stored sample URL the first time
  // we land on a media-header template, so the common "reuse the
  // approved media" case needs no typing. Only seeds when empty to avoid
  // clobbering a URL the user already edited.
  useEffect(() => {
    if (mediaHeaderType && !headerMediaUrl && template.header_media_url) {
      onHeaderMediaUrlChange(template.header_media_url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaHeaderType, template.header_media_url]);

  const headerMediaError = useMemo<'missing' | 'invalid' | null>(() => {
    if (!mediaHeaderType) return null;
    const value = headerMediaUrl.trim();
    if (!value) return 'missing';
    if (!isValidHttpUrl(value)) return 'invalid';
    return null;
  }, [mediaHeaderType, headerMediaUrl]);

  /**
   * A placeholder is "unmapped" if the user hasn't picked either a
   * static value or a field/custom-field source. Blocks Next until
   * every placeholder has something — otherwise the broadcast would
   * ship with empty strings and confuse recipients.
   */
  const unmappedKeys = useMemo(() => {
    const missing: string[] = [];
    for (const item of placeholderInfos) {
      const mapping = variables[item.key];
      if (!mapping || !mapping.value?.trim()) {
        missing.push(item.label);
      }
    }
    return missing;
  }, [placeholderInfos, variables]);

  function sourceLabel(m: VariableMapping) {
    if (m.type === 'field') {
      const field = CONTACT_FIELDS.find((f) => f === m.value);
      return field ? t(`personalize.fieldMap.${field}`) : t('personalize.selectContactField');
    }
    const chosen = customFields.find((f) => f.id === m.value);
    if (chosen) return chosen.field_name;
    if (loadingFields) return t('personalize.loadingFields');
    return customFields.length ? t('personalize.selectCustomField') : t('personalize.noCustomFields');
  }

  const unknown = placeholderInfos.flatMap((item) => unknownFields(variables[item.key]));

  function updateVariable(key: string, mapping: VariableMapping) {
    onUpdate({ ...variables, [key]: mapping });
  }

  const person = people[shown] ?? {
    contact: { ...SAMPLE_CONTACT, name: t('personalize.sampleName'), company: t('personalize.sampleCompany') },
    custom: new Map<string, string>(),
  };

  /** The text as this contact receives it; a placeholder with no source yet stays visible. */
  const substitute = (raw: string, keysFor: (key: string) => string[]) =>
    raw.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (whole, key: string) => {
      const mapping = keysFor(key).map((k) => variables[k]).find(Boolean);
      return mapping?.value?.trim() ? cleanTemplateValue(resolveMapping(mapping, person.contact, person.custom)) : whole;
    });
  const substituteCard = (raw: string, card: number) =>
    substitute(raw, (k) => [`card_${card}_body_${k}`, `card_${card}_${k}`, k]);

  const previewText = substitute(template.body_text ?? '', (k) => [`body_${k}`, k]);
  const previewLabel = person.contact.name || person.contact.phone;
  const isCarousel = template.template_type === 'carousel' || Boolean(template.carousel?.length);

  // WhatsApp refuses a message with an empty value.
  const emptyHere = placeholderInfos
    .filter((item) => variables[item.key]?.value?.trim() && !resolveMapping(variables[item.key], person.contact, person.custom).trim())
    .map((item) => item.label);
  const breaksLost = placeholderInfos.some((item) => {
    const m = variables[item.key];
    return m?.type === 'static' && losesLineBreaks(m.value);
  });

  function openAsTemplate() {
    storeTemplateDraft(draftFromMessage(template, variables, headerMediaUrl, customFields));
    window.open('/settings?tab=templates', '_blank');
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('personalize.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('personalize.subtitle')}
        </p>
      </div>

      {mediaHeaderType && (
        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="mb-3 flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <p className="text-sm font-medium text-foreground">{t('personalize.headerImage')}</p>
            <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium uppercase text-primary">
              {mediaHeaderType}
            </span>
          </div>
          <div className="mb-4">
            <MediaUploadButton key={mediaHeaderType} kind={mediaHeaderType} onUploaded={onHeaderMediaUrlChange} onBusyChange={setUploading} />
          </div>
          <label htmlFor="broadcast-header-url" className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {t('personalize.imageUrl')}
          </label>
          <Input
            id="broadcast-header-url"
            type="url"
            disabled={uploading}
            value={headerMediaUrl}
            onChange={(e) => onHeaderMediaUrlChange(e.target.value)}
            placeholder={t('personalize.imageUrlPlaceholder')}
            className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t('personalize.headerImageDesc')}
          </p>
          {mediaHeaderType === 'image' &&
            headerMediaError === null &&
            headerMediaUrl.trim() && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={headerMediaUrl.trim()}
                alt={t('personalize.headerPreviewAlt')}
                className="mt-3 max-h-40 rounded-lg border border-border object-contain"
              />
            )}
          {headerMediaError && (
            <p className="mt-1.5 text-xs text-amber-300">
              {headerMediaError === 'missing'
                ? t('personalize.mediaUrlRequired')
                : t('personalize.mediaUrlInvalid')}
            </p>
          )}
        </div>
      )}

      {placeholderInfos.length === 0 && !mediaHeaderType ? (
        <div className="rounded-xl border border-border bg-card/50 p-6 text-center">
          <p className="text-sm text-muted-foreground">
            {t('personalize.noPreview')}
          </p>
        </div>
      ) : placeholderInfos.length === 0 ? null : (
        <div className="space-y-4">
          {placeholderInfos.map((item) => {
            const mapping: VariableMapping = variables[item.key] ?? { type: 'static', value: '' };

            return (
              <div
                key={item.key}
                className="rounded-xl border border-border bg-card/50 p-4"
              >
                <div className="mb-3 flex items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-xs font-mono font-medium text-primary">
                    {item.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                      {t('personalize.type')}
                    </label>
                    <Select
                      value={mapping.type}
                      onValueChange={(val) => val && updateVariable(item.key, { type: val as VariableType, value: '' })}
                    >
                      <SelectTrigger className="w-full border-border bg-muted text-foreground">
                        <SelectValue>{t(`personalize.${TYPE_LABEL[mapping.type]}`)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent className="border-border bg-popover">
                        {(Object.keys(TYPE_LABEL) as VariableType[]).map((type) => (
                          <SelectItem key={type} value={type}>{t(`personalize.${TYPE_LABEL[type]}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {mapping.type !== 'static' && (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                        {t('personalize.contactField')}
                      </label>
                      <Select
                        value={mapping.value || ''}
                        onValueChange={(val) => updateVariable(item.key, { ...mapping, value: val || '' })}
                      >
                        <SelectTrigger className="w-full border-border bg-muted text-foreground">
                          <SelectValue>{sourceLabel(mapping)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent className="border-border bg-popover">
                          {mapping.type === 'field'
                            ? CONTACT_FIELDS.map((field) => (
                                <SelectItem key={field} value={field}>{t(`personalize.fieldMap.${field}`)}</SelectItem>
                              ))
                            : customFields.map((f) => (
                                <SelectItem key={f.id} value={f.id}>{f.field_name}</SelectItem>
                              ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                {mapping.type === 'static' ? (
                  <div className="mt-3">
                    <label htmlFor={`text-${item.key}`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
                      {t('personalize.yourText')}
                    </label>
                    <MessageTextEditor
                      id={`text-${item.key}`}
                      value={mapping.value}
                      customFields={customFields}
                      onChange={(value) => updateVariable(item.key, { type: 'static', value, fields: fieldsInText(value, customFields) })}
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {t('personalize.fallbackHint', { example: '{{name|friend}}' })}
                    </p>
                    {unknownFields(mapping).length > 0 && (
                      <p className="mt-1.5 text-xs font-medium text-destructive">
                        {t('personalize.unknownDetail', { names: unknownFields(mapping).join(', ') })}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3">
                    <label htmlFor={`fallback-${item.key}`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
                      {t('personalize.ifEmpty')}
                    </label>
                    <Input
                      id={`fallback-${item.key}`}
                      value={mapping.fallback ?? ''}
                      onChange={(e) => updateVariable(item.key, { ...mapping, fallback: e.target.value })}
                      placeholder={t('personalize.ifEmptyPlaceholder')}
                      className="border-border bg-muted text-foreground placeholder:text-muted-foreground"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Live Preview — rendered as a WhatsApp-style bubble so the user
          sees approximately what the recipient will see. */}
      <div className="rounded-xl border border-border bg-card/50 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Eye className="h-4 w-4 text-primary" />
          <p className="text-sm font-medium text-foreground">{t('personalize.preview')}</p>
          {loadingPreview && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          )}
          <div className="ml-auto flex min-w-0 items-center gap-1">
            {people.length > 1 && (
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t('personalize.previousContact')} onClick={() => setShown((shown + people.length - 1) % people.length)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
            <span className="max-w-40 truncate text-xs text-muted-foreground">{previewLabel}</span>
            {people.length > 1 && (
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t('personalize.nextContact')} onClick={() => setShown((shown + 1) % people.length)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        {isCarousel ? (
        <div className="rounded-lg bg-[#0e1a12] p-3 space-y-3">
          <div className="ml-auto max-w-[85%] rounded-lg bg-primary/30 px-3 py-2 shadow-sm">
            <p className="whitespace-pre-wrap text-sm text-primary">
              {previewText || 'Product catalog recommendation'}
            </p>
          </div>
          {template.carousel && (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {template.carousel.map((card, idx) => (
                <div key={idx} className="w-56 shrink-0 rounded-lg bg-[#18261c] border border-emerald-900/60 p-2.5 shadow-sm space-y-2 text-xs text-emerald-100">
                  <div className="flex h-24 w-full items-center justify-center rounded bg-emerald-950/80 border border-emerald-800/40 text-emerald-400 font-mono text-[10px]">
                    {card.header_format === 'IMAGE' && card.header_media_url ? (
                      <img src={card.header_media_url} alt="card" className="h-full w-full object-cover rounded" />
                    ) : (
                      <span>PRODUCT_CORNER ({card.product_retailer_id || `SKU-00${idx + 1}`})</span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-100 line-clamp-2">
                    {substituteCard(card.body_text || '', idx)}
                  </p>
                  {card.buttons && card.buttons.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-emerald-900/50">
                      {card.buttons.map((b, bIdx) => (
                        <div key={bIdx} className="rounded bg-emerald-900/40 py-1 text-center text-[11px] font-medium text-emerald-300">
                          {substituteCard(b.text, idx)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        ) : (
          <TemplatePreview
            headerFormat={template.header_type ?? 'none'}
            headerText={template.header_content ?? ''}
            headerSample=""
            headerMediaUrl={headerMediaError ? '' : headerMediaUrl.trim()}
            bodyText={previewText}
            bodySamples={[]}
            footerText={template.footer_text ?? ''}
            buttons={template.buttons ?? []}
          />
        )}
        <p className={`mt-2 text-xs ${previewText.length > TEMPLATE_LIMITS.bodyMaxLength ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>
          {t('personalize.length', { count: previewText.length, max: TEMPLATE_LIMITS.bodyMaxLength })}
        </p>
        {emptyHere.length > 0 && (
          <p className="mt-1 text-xs font-medium text-destructive">
            {t('personalize.emptyForContact', { name: previewLabel, keys: emptyHere.join(', ') })}
          </p>
        )}
      </div>

      {breaksLost && (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground">{t('personalize.breaksTitle')}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {t(isCarousel ? 'personalize.breaksBodyShort' : 'personalize.breaksBody')}
            </p>
          </div>
          {!isCarousel && (
            <Button type="button" variant="outline" onClick={openAsTemplate}>
              <FilePlus2 className="h-4 w-4" /> {t('personalize.makeTemplate')}
            </Button>
          )}
        </div>
      )}

      {unmappedKeys.length > 0 && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          {t.rich('personalize.unmappedWarning', {
            keys: unmappedKeys.join(', '),
            mono: (chunks) => <span className="font-mono font-semibold">{chunks}</span>,
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          variant="outline"
          onClick={onBack}
          className="border-border text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('back')}
        </Button>
        <Button
          onClick={onNext}
          disabled={unmappedKeys.length > 0 || headerMediaError !== null || uploading || unknown.length > 0}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {t('next')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
