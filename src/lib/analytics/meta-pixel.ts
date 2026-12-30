// Meta Pixel for the public website only. Nothing from the CRM (customers,
// chats, payments) may ever be passed to these functions.

type Fbq = (command: 'track', event: string, params?: Record<string, string>, options?: { eventID: string }) => void;

declare global {
  interface Window {
    fbq?: Fbq;
  }
}

/** The Pixel ID, or null when it is missing or not a plain number. */
export function pixelId(value: string | undefined = process.env.NEXT_PUBLIC_META_PIXEL_ID): string | null {
  const id = value?.trim() ?? '';
  return /^\d{5,20}$/.test(id) ? id : null;
}

/**
 * Meta's official base code, plus: no automatic events (only the ones we
 * send), no automatic PageView on history changes (it would also count #menu
 * jumps; <MetaPixel> sends them, and Meta drops the second one of a visit
 * unless duplicates are allowed), and nothing on a URL with a sign-in code.
 */
export const pixelScript = (id: string) => `
(function(){
if(/[?#&](code|access_token|refresh_token|token_hash)=/.test(location.href))return;
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq.disablePushState=true;
fbq.allowDuplicatePageViews=true;
fbq('set','autoConfig',false,'${id}');
fbq('init','${id}');
fbq('track','PageView');
})();`;

export function trackPageView() {
  try {
    window.fbq?.('track', 'PageView');
  } catch {
    // Tracking must never break the page.
  }
}

const REPEAT_MS = 2000;
const lastSent = new Map<string, number>();

function eventId(): string {
  // randomUUID is missing in some older in-app browsers.
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** One Lead per WhatsApp click. Repeat clicks on the same button within 2 seconds are ignored. */
export function trackWhatsAppLead(ctaName: string, ctaLocation: string) {
  try {
    if (typeof window === 'undefined' || !window.fbq) return;
    const key = `${ctaLocation}|${ctaName}`;
    const now = Date.now();
    if (now - (lastSent.get(key) ?? -Infinity) < REPEAT_MS) return;
    lastSent.set(key, now);
    window.fbq('track', 'Lead', { content_name: ctaName, content_category: ctaLocation }, { eventID: eventId() });
  } catch {
    // Tracking must never stop WhatsApp from opening.
  }
}

/** True for a link that opens a WhatsApp chat with this number. */
export function isWhatsAppChat(href: string, phone: string): boolean {
  return href.startsWith(`https://wa.me/${phone}?`) || href === `https://wa.me/${phone}`;
}
