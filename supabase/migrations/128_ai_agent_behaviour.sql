-- ============================================================
-- 128: How each workspace's AI agent behaves.
--
-- The rules "never talk about prices", "everything is explained on a call"
-- and the webinar playbook were built into the prompt for EVERY workspace.
-- They are now switches per workspace (src/lib/ai/behaviour.ts):
--   {}  = the normal agent: answers from its business context, prices too.
-- Only the workspace the rules were written for keeps them switched on.
-- Until this runs, the app keeps the old rules everywhere. Idempotent.
-- ============================================================

ALTER TABLE ai_configs ADD COLUMN IF NOT EXISTS behaviour JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE ai_configs DROP CONSTRAINT IF EXISTS ai_configs_behaviour_object;
ALTER TABLE ai_configs ADD CONSTRAINT ai_configs_behaviour_object CHECK (jsonb_typeof(behaviour) = 'object');

-- Revibe: exactly the rules it has today. Never overwrites a later choice.
UPDATE ai_configs
   SET behaviour = '{"goal":"webinar","prices_on_call":true,"details_on_call":true,"health_safe":true,"testimonial_videos":true}'::jsonb
 WHERE account_id = 'ba23ef90-3416-44c9-84dd-b3b859d4d021'
   AND behaviour = '{}'::jsonb;
