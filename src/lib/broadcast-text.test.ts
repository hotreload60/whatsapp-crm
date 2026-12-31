import { describe, expect, it } from 'vitest';

import type { Contact, MessageTemplate } from '@/types';
import { cleanTemplateValue, draftFromMessage, fieldsInText, losesLineBreaks, resolveMapping, unknownFields } from './broadcast-text';

const contact = { id: 'c', name: 'Ed', phone: '911', email: '', company: undefined } as unknown as Contact;
const custom = [{ id: 'f-city', field_name: 'City' }];

describe('broadcast message text', () => {
  it('fills contact details, custom fields and stand-ins', () => {
    const value = 'Hi {{name}} from {{ city }} at {{company|your company}}{{email}}';
    const m = { type: 'static' as const, value, fields: fieldsInText(value, custom) };
    expect(resolveMapping(m, contact, new Map([['f-city', 'Pune']]))).toBe('Hi Ed from Pune at your company');
    expect(unknownFields(m)).toEqual([]);
    expect(resolveMapping({ type: 'field', value: 'email', fallback: 'friend' }, contact)).toBe('friend');
    expect(resolveMapping({ type: 'field', value: 'name', fallback: 'friend' }, contact)).toBe('Ed');
    expect(resolveMapping({ type: 'static', value: ' plain text ' }, contact)).toBe(' plain text ');
  });

  it('finds a mistyped detail and leaves it visible', () => {
    const m = { type: 'static' as const, value: 'Hi {{nmae}}' };
    expect(unknownFields(m)).toEqual(['nmae']);
    expect(resolveMapping(m, contact)).toBe('Hi {{nmae}}');
  });

  it('removes only what WhatsApp refuses', () => {
    expect(cleanTemplateValue('Hello!\r\n\r\n  Welcome\tto us     all')).toBe('Hello! Welcome to us all');
    expect(cleanTemplateValue('two  spaces stay ')).toBe('two  spaces stay ');
    expect(losesLineBreaks('a\nb')).toBe(true);
    expect(losesLineBreaks('one line\n')).toBe(false);
  });

  it('makes a template that keeps the lines and has no customer data', () => {
    const template = {
      name: 'welcome', category: 'Marketing', language: 'en', header_type: 'image', buttons: [],
      body_text: '*Hello {{1}}*,\n\n{{2}}\n\n- Team',
    } as unknown as MessageTemplate;
    const text = 'Hey {{name|there}}!\n\n\n\nSee you in {{City}}.';
    const d = draftFromMessage(template, {
      1: { type: 'field', value: 'name' },
      2: { type: 'static', value: text, fields: fieldsInText(text, custom) },
    }, 'https://x/y.png', custom);
    expect(d.body_text).toBe('*Hello {{1}}*,\n\nHey {{1}}!\n\nSee you in {{2}}.\n\n- Team');
    expect(d.body_samples).toEqual(['Asha', 'City']);
    expect(d).toMatchObject({ name: 'welcome_custom', header_format: 'image', header_media_url: 'https://x/y.png' });
  });
});
