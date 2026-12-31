import type { Metadata, Viewport } from 'next';
import { Google_Sans_Flex } from 'next/font/google';
import '../globals.css';
import { MetaPixel } from '@/components/analytics/meta-pixel';
import { DemoForm } from '@/components/landing/demo-form';
import { pixelId } from '@/lib/analytics/meta-pixel';

// Root layout for the public site (the landing page at "/" and the
// policy pages under /legal). Kept separate
// from the app's root layout — (app)/layout.tsx — so visitors don't
// download the dashboard's translation catalogue, theme provider, toasts
// and dialogs. Route groups don't change URLs.

const sans = Google_Sans_Flex({ variable: '--font-sans', subsets: ['latin'], display: 'swap', adjustFontFallback: false, fallback: ['Arial', 'sans-serif'] });

export const metadata: Metadata = {
  applicationName: 'Flowza',
  formatDetection: { email: false, address: false, telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
};

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const pixel = pixelId();
  return (
    <html lang="en-IN" data-mode="light" data-scroll-behavior="smooth" className={`${sans.variable} text-[16px] antialiased motion-safe:scroll-smooth`}>
      <body className="bg-white font-sans">
        {children}
        <DemoForm />
        {pixel && <MetaPixel id={pixel} />}
      </body>
    </html>
  );
}
