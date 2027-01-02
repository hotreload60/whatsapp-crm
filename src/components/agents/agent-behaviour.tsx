'use client';

// How this workspace's AI agent behaves: a ready-made start, its goal,
// what it may not say, its style and the admin's own rules. Saved with the
// rest of the agent's setup (ai-config.tsx); the rules are applied in
// src/lib/ai/defaults.ts.

import { BadgeIndianRupee, CalendarClock, Check, HeartPulse, PackageSearch, PhoneCall, ShoppingBag, type LucideIcon } from 'lucide-react';
import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  AGENT_EMOJIS,
  AGENT_GOALS,
  AGENT_LANGUAGES,
  AGENT_LENGTHS,
  AGENT_NAME_MAX,
  AGENT_RULES,
  AGENT_TONES,
  BEHAVIOUR_PRESETS,
  BEHAVIOUR_TEXT_MAX,
  type AgentRule,
  type AiBehaviour,
} from '@/lib/ai/behaviour';
import { cn } from '@/lib/utils';

const GOAL_ICON: Record<AiBehaviour['goal'], LucideIcon> = { help: WhatsAppIcon, sell: ShoppingBag, call: PhoneCall, webinar: CalendarClock };
const RULE_ICON: Record<AgentRule, LucideIcon> = { prices_on_call: BadgeIndianRupee, details_on_call: PackageSearch, health_safe: HeartPulse };
const PRESETS = Object.keys(BEHAVIOUR_PRESETS) as (keyof typeof BEHAVIOUR_PRESETS)[];

export function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Choice<T extends string>({ label, value, options, name, onChange, disabled }: {
  label: string;
  value: T;
  options: readonly T[];
  name: (o: T) => string;
  onChange: (v: T) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === value}
            disabled={disabled}
            onClick={() => onChange(o)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              o === value ? 'border-primary bg-primary/12 font-medium text-foreground' : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
            )}
          >
            {name(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AgentBehaviour({ value, onChange, disabled }: { value: AiBehaviour; onChange: (b: AiBehaviour) => void; disabled: boolean }) {
  const t = useTranslations('Settings.aiBehaviour');
  const set = (patch: Partial<AiBehaviour>) => onChange({ ...value, ...patch });
  const isPreset = (p: (typeof PRESETS)[number]) =>
    Object.entries(BEHAVIOUR_PRESETS[p]).every(([k, v]) => value[k as keyof AiBehaviour] === v);

  return (
    <div className="space-y-4">
      <Panel title={t('goalTitle')} description={t('goalDesc')}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t('quickStart')}</span>
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={isPreset(p)}
              disabled={disabled}
              onClick={() => set(BEHAVIOUR_PRESETS[p])}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-60',
                isPreset(p) ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:border-foreground/30',
              )}
            >
              {t(`preset.${p}`)}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label={t('goalTitle')} className="grid gap-2.5 sm:grid-cols-2">
          {AGENT_GOALS.map((g) => {
            const Icon = GOAL_ICON[g];
            const on = value.goal === g;
            return (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => set({ goal: g })}
                className={cn(
                  'relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                  on ? 'border-primary bg-primary/8' : 'border-border hover:border-foreground/30',
                )}
              >
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                  <Icon className="size-4.5" />
                </span>
                <span className="min-w-0 pr-5">
                  <span className="block text-sm font-semibold text-foreground">{t(`goal.${g}`)}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t(`goalHint.${g}`)}</span>
                </span>
                {on && <Check className="absolute top-3.5 right-3.5 size-4 text-primary" />}
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel title={t('rulesTitle')} description={t('rulesDesc')}>
        <div className="divide-y divide-border rounded-xl border border-border">
          {AGENT_RULES.map((r) => {
            const Icon = RULE_ICON[r];
            return (
              <label key={r} htmlFor={`rule-${r}`} className="flex cursor-pointer items-center gap-3 p-3.5">
                <Icon className={cn('size-5 shrink-0', value[r] ? 'text-primary' : 'text-muted-foreground')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{t(`rule.${r}`)}</span>
                  <span className="block text-xs text-muted-foreground">{t(value[r] ? `ruleOn.${r}` : `ruleOff.${r}`)}</span>
                </span>
                <Switch id={`rule-${r}`} checked={value[r]} onCheckedChange={(v) => set({ [r]: v })} disabled={disabled} />
              </label>
            );
          })}
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="call-topics">{t('callTopics')}</Label>
          <Textarea id="call-topics" rows={2} maxLength={BEHAVIOUR_TEXT_MAX} value={value.call_topics} onChange={(e) => set({ call_topics: e.target.value })} placeholder={t('callTopicsPlaceholder')} disabled={disabled} />
        </div>
      </Panel>

      <Panel title={t('styleTitle')} description={t('styleDesc')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="agent-name">{t('agentName')}</Label>
            <Input id="agent-name" maxLength={AGENT_NAME_MAX} value={value.agent_name} onChange={(e) => set({ agent_name: e.target.value })} placeholder={t('agentNamePlaceholder')} disabled={disabled} />
          </div>
          <Choice label={t('tone')} value={value.tone} options={AGENT_TONES} name={(o) => t(`toneName.${o}`)} onChange={(tone) => set({ tone })} disabled={disabled} />
          <Choice label={t('language')} value={value.language} options={AGENT_LANGUAGES} name={(o) => t(`languageName.${o}`)} onChange={(language) => set({ language })} disabled={disabled} />
          <Choice label={t('length')} value={value.length} options={AGENT_LENGTHS} name={(o) => t(`lengthName.${o}`)} onChange={(length) => set({ length })} disabled={disabled} />
          <Choice label={t('emojis')} value={value.emojis} options={AGENT_EMOJIS} name={(o) => t(`emojiName.${o}`)} onChange={(emojis) => set({ emojis })} disabled={disabled} />
        </div>
      </Panel>

      <Panel title={t('ownTitle')} description={t('ownDesc')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['always', 'never'] as const).map((k) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`own-${k}`}>{t(k)}</Label>
              <Textarea id={`own-${k}`} rows={4} maxLength={BEHAVIOUR_TEXT_MAX} value={value[k]} onChange={(e) => set({ [k]: e.target.value })} placeholder={t(`${k}Placeholder`)} disabled={disabled} />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
