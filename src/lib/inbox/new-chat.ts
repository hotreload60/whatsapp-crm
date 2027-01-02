// Starting a chat from our side (Inbox → New chat, contact page).

import { parseInternationalPhone } from '@/lib/whatsapp/phone-utils';

/** Shown first; the field stays editable. */
export const DEFAULT_COUNTRY_CODE = '91';

/**
 * Country code + number as typed → digits for WhatsApp, or null. A number
 * typed with its own "+" wins over the code; a leading 0 is dropped. An
 * Indian number must be a 10-digit mobile: a wrong one would reach a stranger.
 */
export function joinPhone(code: string, number: string): string | null {
  const typed = number.trim();
  const cc = code.replace(/\D/g, '');
  if (!cc && !typed.startsWith('+')) return null;
  const digits = typed.startsWith('+')
    ? parseInternationalPhone(typed)
    : parseInternationalPhone(`+${cc}${typed.replace(/\D/g, '').replace(/^0+/, '')}`);
  if (!digits || (digits.startsWith('91') && !/^91[6-9]\d{9}$/.test(digits))) return null;
  return digits;
}

/** What was typed in the search looks like a phone number → the number part for the form, else null. */
export function typedNumber(search: string): string | null {
  const s = search.trim();
  if (!/^[+\d][\d\s().-]*$/.test(s)) return null;
  const digits = s.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (s.startsWith('+')) return `+${digits}`;
  return /^91[6-9]\d{9}$/.test(digits) ? digits.slice(2) : digits;
}

/** Opens (or finds) the chat and gives its id. Sends nothing. Throws a message to show. */
export async function startChat(who: { contact_id: string } | { phone: string; name?: string }, failed: string): Promise<string> {
  const res = await fetch('/api/conversations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(who) }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { conversation_id?: string; error?: string } | null;
  if (!res?.ok || !json?.conversation_id) throw new Error(json?.error || failed);
  return json.conversation_id;
}
