'use client';

// Rendered by the public site's root layout only, never by the CRM's.

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { isWhatsAppChat, pixelScript, trackPageView, trackWhatsAppLead } from '@/lib/analytics/meta-pixel';

export function MetaPixel({ id, phone }: { id: string; phone: string }) {
  const pathname = usePathname();
  const counted = useRef(pathname); // the script counts the first page itself

  useEffect(() => {
    if (counted.current === pathname) return;
    counted.current = pathname;
    trackPageView();
  }, [pathname]);

  // One listener covers every WhatsApp link. It only listens: the link opens
  // exactly as it would without it.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.type === 'auxclick' && e.button !== 1) return; // middle click opens the link too
      const link = e.target instanceof Element ? e.target.closest('a') : null;
      if (!link || !isWhatsAppChat(link.href, phone)) return;
      trackWhatsAppLead(link.dataset.cta ?? 'WhatsApp link', link.dataset.ctaLocation ?? 'other');
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('auxclick', onClick, true);
    };
  }, [phone]);

  return <Script id="meta-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: pixelScript(id) }} />;
}
