import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { LEGAL_PAGES, LEGAL_UPDATED, legalHref, legalPage, type Block } from '@/components/landing/legal-content';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';
import { SITE_NAME, SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => LEGAL_PAGES.map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = legalPage((await params).slug);
  if (!page) return {};
  return {
    metadataBase: new URL(SITE_URL),
    title: { absolute: `${page.title} | ${SITE_NAME}` },
    description: page.description,
    alternates: { canonical: legalHref(page.slug) },
    openGraph: { type: 'article', url: legalHref(page.slug), siteName: SITE_NAME, title: `${page.title} | ${SITE_NAME}`, description: page.description },
  };
}

function Content({ block }: { block: Block }) {
  if (typeof block === 'string') return <p>{block}</p>;
  if ('list' in block) return <ul className="list-disc space-y-2 pl-5 marker:text-[#0a7f5a]">{block.list.map((x) => <li key={x}>{x}</li>)}</ul>;
  const { head, rows } = block.table;
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#e3e9e5]" tabIndex={0} role="group" aria-label={`Table: ${head.join(', ')}`}>
      <table className="w-full text-left text-[15px]">
        <thead className="bg-[#f5f8f6] text-[#0f1a15]"><tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-[#e3e9e5] align-top">{r.map((c, i) => <td key={i} className={`px-4 py-3 ${i === 0 ? 'min-w-36 font-medium text-[#0f1a15]' : 'min-w-44'}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default async function LegalRoute({ params }: Props) {
  const page = legalPage((await params).slug);
  if (!page) notFound();
  return (
    <div className="lp min-h-screen bg-white text-[#0f1a15] antialiased selection:bg-[#bdebd3]">
      <SiteHeader />
      <main>
        <header className="lp-hero-light px-4 pt-32 pb-8 sm:px-6 sm:pt-36 sm:pb-10 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <h1 className="max-w-4xl text-4xl leading-[1.05] font-medium tracking-[-.04em] text-balance sm:text-6xl">{page.title}</h1>
            <p className="mt-5 text-base text-[#45524b]">Last updated {LEGAL_UPDATED}</p>
          </div>
        </header>
        <div className="px-4 pb-20 sm:px-6 lg:px-8"><div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-20">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24">
              <p className="text-sm font-medium">On this page</p>
              <ul className="mt-3 border-l border-[#e3e9e5]">
                {page.sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-[15px] text-[#55615b] transition-colors hover:border-[#0a7f5a] hover:text-[#0f1a15]">{s.title}</a></li>)}
              </ul>
            </div>
          </nav>
          <article className="max-w-3xl">
            <div className="rounded-[28px] bg-[#e7f6ef] p-7">
              <h2 className="text-lg font-medium">In short</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-[#2f4a3e] marker:text-[#0a7f5a]">{page.summary.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
            {page.sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24 pt-12">
                <h2 className="text-2xl font-medium tracking-[-.02em]">{s.title}</h2>
                <div className="mt-4 space-y-4 text-base leading-[1.7] text-[#45524b]">{s.body.map((b, i) => <Content key={i} block={b} />)}</div>
              </section>
            ))}
            <nav aria-label="Other policies" className="mt-16 border-t border-[#e3e9e5] pt-8">
              <h2 className="text-lg font-medium">Other policies</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {LEGAL_PAGES.filter((p) => p.slug !== page.slug).map((p) => <li key={p.slug}><Link href={legalHref(p.slug)} className="block rounded-full border border-[#dbe5df] px-4 py-2 text-[15px] text-[#3c4a43] transition-colors hover:border-[#0a7f5a] hover:bg-[#eef6f1]">{p.short}</Link></li>)}
              </ul>
            </nav>
          </article>
        </div></div>
      </main>
      <SiteFooter />
    </div>
  );
}
