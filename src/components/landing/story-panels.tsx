// The four example screens in the landing page's story. Names, dates and
// amounts are made up.

import type { ComponentType, ReactNode } from 'react';
import { Check, Clock, CreditCard, FileText, PhoneCall, PhoneMissed, Search, Send, Split, UserPlus } from 'lucide-react';
import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';

type Icon = ComponentType<{ className?: string; strokeWidth?: number }>;

function Shell({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[28px] border border-[#dfe7e2] bg-white text-left shadow-[0_50px_90px_-40px_rgba(12,58,40,.5)]">
      <div className="flex items-center justify-between border-b border-[#e8eeea] px-6 py-4">
        <p className="text-[15px] font-semibold text-[#0f1a15]">{title}</p>
        <p className="rounded-full bg-[#e7f6ef] px-3 py-1 text-xs font-medium text-[#07543c]">{note}</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 bg-[#f7faf8] px-6 py-5">{children}</div>
    </div>
  );
}

function Avatar({ text, tone }: { text: string; tone: string }) {
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${tone}`}>{text}</span>;
}

function Row({ children, on }: { children: ReactNode; on?: boolean }) {
  return <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${on ? 'border-[#9fdcc0] bg-[#eefaf4]' : 'border-[#e8eeea] bg-white'}`}>{children}</div>;
}

const TONES = ['bg-[#d3f2e2] text-[#07543c]', 'bg-[#dfeaf8] text-[#2c5688]', 'bg-[#fbe8d8] text-[#8a4d1d]', 'bg-[#ece6fa] text-[#5b459b]'];

function Person({ i, initials, name, line, end, on }: { i: number; initials: string; name: string; line: string; end: ReactNode; on?: boolean }) {
  return (
    <Row on={on}>
      <Avatar text={initials} tone={TONES[i % TONES.length]} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-[#0f1a15]">{name}</span>
        <span className="block truncate text-xs text-[#5f6b65]">{line}</span>
      </span>
      <span className="shrink-0 text-xs text-[#5f6b65]">{end}</span>
    </Row>
  );
}

export function InboxPanel() {
  return (
    <Shell title="Inbox" note="3 people online">
      <div className="flex items-center gap-2 rounded-full border border-[#e3e9e5] bg-white px-4 py-2.5 text-sm text-[#6a766f]"><Search className="h-4 w-4" /> Search a name, number or message</div>
      <Person on i={0} initials="PS" name="Priya S." line="Is the weekend batch still open?" end="Neha" />
      <Person i={1} initials="RK" name="Ravi K." line="Voice note, 0:14" end="Amit" />
      <Person i={2} initials="NM" name="Nidhi M." line="Can I pay in two parts?" end="Neha" />
      <Person i={3} initials="AS" name="Arjun S." line="See you on Sunday" end="Not assigned" />
    </Shell>
  );
}

function Node({ icon: I, title, sub, on }: { icon: Icon; title: string; sub: string; on?: boolean }) {
  return (
    <Row on={on}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${on ? 'bg-[#0a7f5a] text-white' : 'bg-[#eff4f1] text-[#3c4a43]'}`}><I className="h-4 w-4" /></span>
      <span className="min-w-0"><span className="block text-sm font-medium text-[#0f1a15]">{title}</span><span className="block truncate text-xs text-[#5f6b65]">{sub}</span></span>
    </Row>
  );
}
const Link = () => <span className="mx-auto -my-1.5 h-4 w-px bg-[#a9c9b9]" />;

export function JourneyPanel() {
  return (
    <Shell title="New enquiry journey" note="Running">
      <Node icon={UserPlus} title="A new lead arrives" sub="From your website or WhatsApp" />
      <Link />
      <Node icon={Send} title="Send the welcome message" sub="Within a minute" />
      <Link />
      <Node on icon={Clock} title="Wait for a reply" sub="Up to 1 day" />
      <Link />
      <div className="flex items-center justify-center gap-2 text-xs text-[#5f6b65]"><Split className="h-3.5 w-3.5" /> depends on the reply</div>
      <div className="grid grid-cols-2 gap-3">
        <Node icon={FileText} title="Send details" sub="Wants to know more" />
        <Node icon={PhoneCall} title="Book a call" sub="Wants to talk" />
      </div>
    </Shell>
  );
}

export function CallbackPanel() {
  return (
    <Shell title="Callbacks today" note="3 to call">
      <Person on i={0} initials="PS" name="Priya S." line="Asked for a call at 10:43" end={<span className="flex items-center gap-1 font-medium text-[#07543c]"><Clock className="h-3.5 w-3.5" /> 4:30 PM</span>} />
      <Person i={1} initials="RK" name="Ravi K." line="No answer, call again" end={<span className="flex items-center gap-1"><PhoneMissed className="h-3.5 w-3.5" /> 6:00 PM</span>} />
      <Person i={2} initials="NM" name="Nidhi M." line="Wants to discuss instalments" end="6:30 PM" />
      <Person i={3} initials="AS" name="Arjun S." line="Call finished" end={<span className="flex items-center gap-1 font-medium text-[#07543c]"><Check className="h-3.5 w-3.5" /> Done</span>} />
      <p className="flex items-center gap-2 px-1 text-xs text-[#5f6b65]"><WhatsAppIcon className="h-3.5 w-3.5" /> The caller gets a reminder before each one.</p>
    </Shell>
  );
}

export function MoneyPanel() {
  return (
    <Shell title="Nidhi M." note="Part paid">
      <div className="rounded-2xl border border-[#e8eeea] bg-white p-5">
        <div className="flex items-end justify-between">
          <span><span className="block text-xs text-[#5f6b65]">Received</span><span className="block text-3xl font-medium tracking-[-.02em] text-[#0f1a15]">₹6,000</span></span>
          <span className="text-right"><span className="block text-xs text-[#5f6b65]">Still due</span><span className="block text-lg font-medium text-[#8a4d1d]">₹4,000</span></span>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#e8eeea]"><div className="h-full w-[60%] rounded-full bg-[#0a7f5a]" /></div>
      </div>
      <Row><CreditCard className="h-4 w-4 text-[#3c4a43]" /><span className="flex-1 text-sm text-[#0f1a15]">First part, UPI</span><span className="text-sm font-medium text-[#07543c]">₹6,000 paid</span></Row>
      <Row><Clock className="h-4 w-4 text-[#3c4a43]" /><span className="flex-1 text-sm text-[#0f1a15]">Second part, due 5 January</span><span className="text-sm font-medium text-[#8a4d1d]">₹4,000 due</span></Row>
    </Shell>
  );
}
