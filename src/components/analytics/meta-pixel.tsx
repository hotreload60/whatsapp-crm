'use client';

// Rendered by the public site's root layout only, never by the CRM's.
// Page views only; the demo form sends the Lead.

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { pixelScript, trackPageView } from '@/lib/analytics/meta-pixel';

export function MetaPixel({ id }: { id: string }) {
  const pathname = usePathname();
  const counted = useRef(pathname); // the script counts the first page itself

  useEffect(() => {
    if (counted.current === pathname) return;
    counted.current = pathname;
    trackPageView();
  }, [pathname]);

  return <Script id="meta-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: pixelScript(id) }} />;
}
