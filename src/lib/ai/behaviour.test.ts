import { describe, expect, it } from 'vitest'

import { OPEN_BEHAVIOUR, parseBehaviour, WEBINAR_BEHAVIOUR, type AiBehaviour } from './behaviour'
import { buildSystemPrompt, PAYMENT_CLAIM_SENTINEL } from './defaults'

const prompt = (behaviour?: AiBehaviour, liveContext = 'Current date and time: now') =>
  buildSystemPrompt({ userPrompt: 'We sell meals. Weekly plan ₹1,499.', mode: 'auto_reply', knowledge: ['Trial meal ₹199'], liveContext, behaviour })

describe('parseBehaviour', () => {
  it('is the normal agent for empty, broken or unknown values', () => {
    for (const raw of [{}, null, undefined, 'x', [], { goal: 'hack', prices_on_call: 'yes', tone: 4 }]) expect(parseBehaviour(raw)).toEqual(OPEN_BEHAVIOUR)
  })
  it('keeps valid choices and trims long text', () => {
    const b = parseBehaviour({ goal: 'call', prices_on_call: true, language: 'english', agent_name: '  Asha \n K ', never: 'x'.repeat(5000) })
    expect(b).toMatchObject({ goal: 'call', prices_on_call: true, language: 'english', agent_name: 'Asha K' })
    expect(b.never).toHaveLength(1500)
  })
})

describe('system prompt per workspace', () => {
  it('a normal workspace shares prices and is not pushed to a call or a webinar', () => {
    const p = prompt(OPEN_BEHAVIOUR)
    expect(p).toContain('answer directly in this chat with the exact details')
    expect(p).toContain('Trial meal ₹199')
    expect(p).not.toMatch(/STRICT PRICING|STRICT CONTENT|webinar|the program|Want to see testimonials/i)
    expect(p).toContain(PAYMENT_CLAIM_SENTINEL)
  })
  it('mentions webinar dates only when the workspace has sessions', () => {
    expect(prompt(OPEN_BEHAVIOUR, 'Upcoming webinar sessions (the official schedule):\n- Sun')).toContain('For webinar dates')
  })
  it('the webinar workspace keeps every rule, also when nothing is stored yet', () => {
    const p = prompt(WEBINAR_BEHAVIOUR)
    for (const s of ['STRICT PRICING & PAYMENT RULE', 'STRICT CONTENT & HEALTH RULE', 'Never describe what the program includes', 'Want to see testimonials', 'NOT IN THE JOURNEY', 'Do NOT send the webinar link']) expect(p).toContain(s)
    expect(p).not.toContain('PRICES & DETAILS:')
    expect(prompt(undefined)).toBe(p)
  })
  it('each restriction works on its own', () => {
    const price = prompt({ ...OPEN_BEHAVIOUR, prices_on_call: true })
    expect(price).toContain('STRICT PRICING')
    expect(price).not.toContain('STRICT CONTENT')
    const health = prompt({ ...OPEN_BEHAVIOUR, health_safe: true })
    expect(health).toContain('Never ask for, or encourage the customer to send, medical reports')
    expect(health).not.toMatch(/STRICT PRICING|products, services or programs/)
    expect(prompt({ ...OPEN_BEHAVIOUR, details_on_call: true })).toContain('Never explain in chat what our products')
  })
  it("adds the admin's own style and rules", () => {
    const p = prompt({ ...OPEN_BEHAVIOUR, agent_name: 'Asha', tone: 'professional', language: 'english', emojis: 'none', length: 'detailed', always: 'Mention free delivery', never: 'Talk about rivals', call_topics: 'Bulk orders' })
    for (const s of ['Your name is Asha', 'polite and professional', 'always reply in simple English', 'do not use any', 'full, detailed answers', 'ALWAYS:\nMention free delivery', 'NEVER:\nTalk about rivals', 'Bulk orders']) expect(p).toContain(s)
    expect(prompt(OPEN_BEHAVIOUR)).not.toContain('RULES SET BY THIS BUSINESS')
  })
})
