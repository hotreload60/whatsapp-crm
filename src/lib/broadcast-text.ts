// The text an admin writes for a broadcast variable: contact details
// inside it, WhatsApp's rules for it, and turning it into a new template.

import type { Contact, MessageTemplate, TemplateButton } from '@/types';
import { extractTemplateVariables } from '@/lib/whatsapp/template-validators';

/**
 * How one template placeholder gets its value for each contact.
 * `fields` lists the custom fields used inside a text (name → id);
 * `fallback` is sent when the contact has no value.
 */
export type VariableMapping =
  | { type: 'static'; value: string; fields?: Record<string, string> }
  | { type: 'field'; value: string; fallback?: string }
  | { type: 'custom_field'; value: string; fallback?: string };

export const CONTACT_FIELDS = ['name', 'phone', 'email', 'company'] as const;
type ContactField = (typeof CONTACT_FIELDS)[number];

const isContactField = (s: string): s is ContactField => (CONTACT_FIELDS as readonly string[]).includes(s);

/** `{{name}}`, `{{City}}`, or with a stand-in for an empty value: `{{name|friend}}`. */
const TOKEN = /\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g;

/** Custom fields a text uses, by the name written in it. */
export function fieldsInText(text: string, custom: { id: string; field_name: string }[]): Record<string, string> | undefined {
  const used: Record<string, string> = {};
  for (const [, key] of text.matchAll(TOKEN)) {
    if (isContactField(key.toLowerCase())) continue;
    const f = custom.find((c) => c.field_name.trim().toLowerCase() === key.toLowerCase());
    if (f) used[key] = f.id;
  }
  return Object.keys(used).length ? used : undefined;
}

/** `{{…}}` names in the text that are no contact detail (a typing mistake). */
export function unknownFields(m: VariableMapping | undefined): string[] {
  if (m?.type !== 'static') return [];
  return [...m.value.matchAll(TOKEN)].map(([, key]) => key).filter((key) => !isContactField(key.toLowerCase()) && !m.fields?.[key]);
}

const hasBreaks = /[\r\n\t\u2028\u2029]| {5,}/;

/** True when WhatsApp would refuse this value as written (line breaks, tabs, long gaps). */
export const losesLineBreaks = (text: string) => hasBreaks.test(text.trim());

/**
 * WhatsApp refuses a template value with a line break, a tab or more than
 * four spaces in a row ("Param text cannot have new-line/tab characters…").
 * Such a gap becomes one space; every other value is left as it is.
 */
export function cleanTemplateValue(text: string): string {
  return hasBreaks.test(text) ? text.replace(/\s*[\r\n\t\u2028\u2029]\s*/g, ' ').replace(/ {5,}/g, ' ').trim() : text;
}

/** The value one contact gets, before WhatsApp's whitespace rule. */
export function resolveMapping(m: VariableMapping | undefined, contact: Contact, customValues?: Map<string, string>): string {
  if (!m || !m.value?.trim()) return '';
  const builtin = (key: ContactField) => contact[key] ?? '';
  if (m.type === 'static') {
    return m.value.replace(TOKEN, (whole, key: string, fallback?: string) => {
      const name = key.toLowerCase();
      const id = m.fields?.[key];
      if (!isContactField(name) && !id) return whole;
      const value = isContactField(name) ? builtin(name) : (customValues?.get(id!) ?? '');
      return value.trim() ? value : (fallback ?? '').trim();
    });
  }
  const value = m.type === 'field' ? (isContactField(m.value) ? builtin(m.value) : '') : (customValues?.get(m.value) ?? '');
  return value.trim() ? value : (m.fallback?.trim() ?? '');
}

// ------------------------------------------------------------------
// Turn the message into a new template, where line breaks are allowed.
// ------------------------------------------------------------------

export interface TemplateDraft {
  name: string;
  category: MessageTemplate['category'];
  language: string;
  header_format: 'none' | 'text' | 'image' | 'video' | 'document';
  header_content: string;
  header_media_url: string;
  header_sample: string;
  body_text: string;
  body_samples: string[];
  footer_text: string;
  buttons: TemplateButton[];
}

/** Made-up examples for Meta's review: never a real customer's details. */
const SAMPLE: Record<ContactField, string> = { name: 'Asha', phone: '919876543210', email: 'asha@example.com', company: 'Example Company' };

export function draftFromMessage(
  template: MessageTemplate,
  variables: Record<string, VariableMapping>,
  headerMediaUrl: string,
  custom: { id: string; field_name: string }[],
): TemplateDraft {
  const order: string[] = [];
  const samples: string[] = [];
  const placeholder = (id: string, sample: string) => {
    if (!order.includes(id)) {
      order.push(id);
      samples.push(sample);
    }
    return `{{${order.indexOf(id) + 1}}}`;
  };
  const customName = (id: string) => custom.find((c) => c.id === id)?.field_name ?? 'Sample';

  const keys = new Set(extractTemplateVariables(template.body_text));
  const body = template.body_text.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (whole, key: string) => {
    const m = keys.has(key) ? (variables[`body_${key}`] ?? variables[key]) : undefined;
    if (!m?.value?.trim()) return whole;
    if (m.type === 'field') return placeholder(m.value, isContactField(m.value) ? SAMPLE[m.value] : 'Sample');
    if (m.type === 'custom_field') return placeholder(m.value, customName(m.value));
    return m.value.trim().replace(TOKEN, (token, k: string) => {
      const name = k.toLowerCase();
      if (isContactField(name)) return placeholder(name, SAMPLE[name]);
      return m.fields?.[k] ? placeholder(m.fields[k], customName(m.fields[k])) : token;
    });
  });

  return {
    name: `${template.name.replace(/_custom(_\d+)?$/, '')}_custom`.slice(0, 512),
    category: template.category,
    language: template.language || 'en_US',
    header_format: template.header_type ?? 'none',
    header_content: template.header_content ?? '',
    header_media_url: headerMediaUrl.trim() || template.header_media_url || '',
    header_sample: template.sample_values?.header?.[0] ?? '',
    body_text: body.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
    body_samples: samples,
    footer_text: template.footer_text ?? '',
    buttons: template.buttons ?? [],
  };
}

// Handed to the template editor, which opens in another tab so the
// broadcast being written stays open.
const DRAFT_KEY = 'flowza.template-draft';

export function storeTemplateDraft(draft: TemplateDraft) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

/** The waiting draft, once. */
export function takeTemplateDraft(): TemplateDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    localStorage.removeItem(DRAFT_KEY);
    const draft = raw ? (JSON.parse(raw) as TemplateDraft) : null;
    return draft && typeof draft.body_text === 'string' ? draft : null;
  } catch {
    return null;
  }
}
