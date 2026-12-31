-- ============================================================
-- 127: free demo requests from the public website.
--
-- One row per phone number (asking again updates it). These are Flowza's
-- own leads, not a customer workspace's, so there is no account_id and no
-- policy: only the server (service role) can read or write them, for the
-- system admin's page. Also one more notification type, "demo_request".
-- No existing row is changed. Idempotent, safe to re-run.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.demo_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  phone         TEXT NOT NULL UNIQUE CHECK (phone ~ '^[1-9][0-9]{7,14}$'),
  business      TEXT NOT NULL CHECK (char_length(business) BETWEEN 2 AND 120),
  best_time     TEXT CHECK (best_time IN ('morning', 'afternoon', 'evening')),
  plan          TEXT CHECK (char_length(plan) <= 40),
  button        TEXT CHECK (char_length(button) <= 80),
  campaign      TEXT CHECK (char_length(campaign) <= 120),
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'done', 'not_interested')),
  times         INTEGER NOT NULL DEFAULT 1,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_demo_requests_requested ON public.demo_requests (requested_at DESC);

ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_requests FROM anon, authenticated;
GRANT ALL ON public.demo_requests TO service_role;

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'conversation_assigned', 'callback_requested', 'callback_overdue', 'callback_returned',
    'health_alert', 'health_summary', 'lead_returned',
    'payment_click', 'message_failed', 'window_closing',
    'callback_assigned', 'demo_request'
  ));
