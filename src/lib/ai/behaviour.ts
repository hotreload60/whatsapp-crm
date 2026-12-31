// ============================================================
// How a workspace's AI agent behaves (ai_configs.behaviour, migration 128).
//
// Every workspace starts OPEN: the agent answers from the business context
// and knowledge base, prices included. The restrictions one client needs
// ("prices only on a call", the webinar playbook, …) are switches here, off
// unless that workspace turns them on. Client-safe: the settings screen
// uses the same lists.
// ============================================================

export const AGENT_GOALS = ['help', 'sell', 'call', 'webinar'] as const
export const AGENT_TONES = ['warm', 'professional', 'playful'] as const
export const AGENT_LANGUAGES = ['auto', 'customer', 'english', 'hinglish'] as const
export const AGENT_LENGTHS = ['short', 'medium', 'detailed'] as const
export const AGENT_EMOJIS = ['few', 'none', 'many'] as const
/** Restrictions a workspace can switch on. */
export const AGENT_RULES = ['prices_on_call', 'details_on_call', 'health_safe'] as const

export type AgentRule = (typeof AGENT_RULES)[number]

export interface AiBehaviour extends Record<AgentRule, boolean> {
  goal: (typeof AGENT_GOALS)[number]
  /**
   * "Reviews?" / "testimonials" is answered with the built-in videos
   * (src/lib/contacts/testimonials.ts). They are one client's own customers,
   * so this is set in the database only, never from the settings screen.
   */
  testimonial_videos: boolean
  tone: (typeof AGENT_TONES)[number]
  language: (typeof AGENT_LANGUAGES)[number]
  length: (typeof AGENT_LENGTHS)[number]
  emojis: (typeof AGENT_EMOJIS)[number]
  /** Name the agent signs/introduces itself with; '' = none. */
  agent_name: string
  /** Topics answered only on a call, in the admin's words. */
  call_topics: string
  /** "Always do" / "Never do" rules, one per line. */
  always: string
  never: string
}

export const BEHAVIOUR_TEXT_MAX = 1500
export const AGENT_NAME_MAX = 40

/** The normal agent: no restrictions. */
export const OPEN_BEHAVIOUR: AiBehaviour = {
  goal: 'help',
  prices_on_call: false,
  details_on_call: false,
  health_safe: false,
  testimonial_videos: false,
  tone: 'warm',
  language: 'auto',
  length: 'short',
  emojis: 'few',
  agent_name: '',
  call_topics: '',
  always: '',
  never: '',
}

/**
 * The webinar playbook with every restriction on. It was built in for all
 * workspaces before migration 128, so it also applies until that has run.
 */
export const WEBINAR_BEHAVIOUR: AiBehaviour = {
  ...OPEN_BEHAVIOUR,
  goal: 'webinar',
  prices_on_call: true,
  details_on_call: true,
  health_safe: true,
  testimonial_videos: true,
}

/** Ready-made starting points; they set only the goal and the restrictions. */
export const BEHAVIOUR_PRESETS = {
  open: { goal: 'help', prices_on_call: false, details_on_call: false, health_safe: false },
  sell: { goal: 'sell', prices_on_call: false, details_on_call: false, health_safe: false },
  call: { goal: 'call', prices_on_call: true, details_on_call: true, health_safe: false },
} as const satisfies Record<string, Pick<AiBehaviour, 'goal' | AgentRule>>

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Clean a stored or submitted value; anything missing or unknown = the normal agent. */
export function parseBehaviour(raw: unknown): AiBehaviour {
  const o = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  return {
    goal: pick(AGENT_GOALS, o.goal, OPEN_BEHAVIOUR.goal),
    prices_on_call: o.prices_on_call === true,
    details_on_call: o.details_on_call === true,
    health_safe: o.health_safe === true,
    testimonial_videos: o.testimonial_videos === true,
    tone: pick(AGENT_TONES, o.tone, OPEN_BEHAVIOUR.tone),
    language: pick(AGENT_LANGUAGES, o.language, OPEN_BEHAVIOUR.language),
    length: pick(AGENT_LENGTHS, o.length, OPEN_BEHAVIOUR.length),
    emojis: pick(AGENT_EMOJIS, o.emojis, OPEN_BEHAVIOUR.emojis),
    agent_name: text(o.agent_name, AGENT_NAME_MAX).replace(/\s+/g, ' '),
    call_topics: text(o.call_topics, BEHAVIOUR_TEXT_MAX),
    always: text(o.always, BEHAVIOUR_TEXT_MAX),
    never: text(o.never, BEHAVIOUR_TEXT_MAX),
  }
}

/** The database column does not exist yet (migration 128 not run). */
export const isBehaviourMissing = (error: { message?: string } | null | undefined): boolean =>
  /behaviour/.test(error?.message ?? '')

const STYLE: { [K in 'tone' | 'language' | 'length' | 'emojis']: Partial<Record<AiBehaviour[K], string>> } = {
  tone: {
    professional: 'Tone: polite and professional, clear and to the point; no slang.',
    playful: 'Tone: fun, lively and friendly, like a cheerful person chatting; stay respectful.',
  },
  language: {
    customer: 'Language: reply in the same language and the same script the customer writes in (Devanagari stays Devanagari).',
    english: 'Language: always reply in simple English, whatever language the customer uses.',
    hinglish: 'Language: always reply in natural Hinglish (Hindi in Roman letters with everyday English words), unless the customer asks for another language.',
  },
  length: {
    medium: 'Length: a complete answer in about 3-6 sentences or a short list.',
    detailed: 'Length: give full, detailed answers with all the relevant facts, neatly split into short paragraphs or bullet points.',
  },
  emojis: {
    none: 'Emojis: do not use any.',
    many: 'Emojis: use them freely to keep the chat lively.',
  },
}

/** The admin's style and own rules as a prompt section; null when all is default. */
export function customRules(b: AiBehaviour): string | null {
  const lines = [
    b.agent_name && `Your name is ${b.agent_name}. Use it when you introduce yourself or are asked who you are.`,
    STYLE.tone[b.tone],
    STYLE.language[b.language],
    STYLE.length[b.length],
    STYLE.emojis[b.emojis],
  ]
    .filter(Boolean)
    .map((l) => `- ${l}`)
  if (b.always) lines.push(`- ALWAYS:\n${b.always}`)
  if (b.never) lines.push(`- NEVER:\n${b.never}`)
  if (b.call_topics)
    lines.push(
      `- ONLY ON A CALL: do not answer questions on these topics in chat, even if the answer appears above; say warmly that our team will explain it on a call and ask when suits them. Topics:\n${b.call_topics}`,
    )
  return lines.length ? `RULES SET BY THIS BUSINESS (they override the general standards above):\n${lines.join('\n')}` : null
}
