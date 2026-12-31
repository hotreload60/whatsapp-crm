import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

// decrypt is identity in tests so we don't depend on real ciphertext.
vi.mock('@/lib/whatsapp/encryption', () => ({
  decrypt: (v: string) => `plain:${v}`,
}))

import { loadAiBehaviour, loadAiConfig } from './config'
import { OPEN_BEHAVIOUR, WEBINAR_BEHAVIOUR } from './behaviour'

function dbReturning(row: Record<string, unknown> | null): SupabaseClient {
  const chain = {
    from: () => chain,
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: row, error: null }),
  }
  return chain as unknown as SupabaseClient
}

const ROW = {
  provider: 'openai',
  model: 'gpt-x',
  base_url: null,
  api_key: 'enc-key',
  system_prompt: null,
  is_active: false,
  auto_reply_enabled: false,
  auto_reply_max_per_conversation: 3,
  embeddings_api_key: null,
}

describe('loadAiConfig requireActive', () => {
  it('returns null for an inactive config by default', async () => {
    expect(await loadAiConfig(dbReturning(ROW), 'acct')).toBeNull()
  })

  it('returns the config when requireActive is false (Playground path)', async () => {
    const config = await loadAiConfig(dbReturning(ROW), 'acct', {
      requireActive: false,
    })
    expect(config).not.toBeNull()
    expect(config!.provider).toBe('openai')
    expect(config!.baseUrl).toBeNull()
    expect(config!.apiKey).toBe('plain:enc-key')
  })

  it('returns null when there is no row', async () => {
    expect(
      await loadAiConfig(dbReturning(null), 'acct', { requireActive: false }),
    ).toBeNull()
  })
})

describe('behaviour (migration 128)', () => {
  const load = (row: Record<string, unknown>) => loadAiConfig(dbReturning({ ...ROW, ...row }), 'acct', { requireActive: false })
  it('keeps the old strict rules until the column exists', async () => {
    expect((await load({}))!.behaviour).toEqual(WEBINAR_BEHAVIOUR)
  })
  it('is the normal agent for a workspace that set nothing', async () => {
    expect((await load({ behaviour: {} }))!.behaviour).toEqual(OPEN_BEHAVIOUR)
  })
  it('reads the config without the column when the database lacks it', async () => {
    const asked: string[] = []
    const chain = {
      from: () => chain,
      select: (c: string) => (asked.push(c), chain),
      eq: () => chain,
      maybeSingle: async () =>
        asked.at(-1)!.includes('behaviour') ? { data: null, error: { message: 'column ai_configs.behaviour does not exist' } } : { data: ROW, error: null },
    }
    const db = chain as unknown as SupabaseClient
    expect((await loadAiConfig(db, 'acct', { requireActive: false }))!.behaviour!.prices_on_call).toBe(true)
    expect((await loadAiBehaviour(db, 'acct'))!.testimonial_videos).toBe(true)
  })
})
