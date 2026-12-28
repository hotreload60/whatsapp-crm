-- ============================================================
-- 124: Daily payment report (Payments → Daily report).
--
--   payment_screenshots    one row per payment receipt a person sent on
--                          WhatsApp (who, when, amount, image, tag)
--   payment_reports        one row per day: the PDF saved at 11 PM (IST)
--   payment-reports bucket the PDFs, private: opened by the server only
--
-- Members read what they may see in Payments (callers: their own leads).
-- Every write goes through the server (service role).
-- No change to any existing table. One existing function is replaced:
-- redeem_invitation (109) also checks the two new tables. Rows of earlier days are filled in
-- from the chats when a day is opened (src/lib/payments/report.ts).
-- Idempotent — safe to re-run. The app works without it (the page then
-- says it is not set up yet).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.payment_screenshots (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  -- Kept without them when the contact or the chat is deleted.
  contact_id      UUID REFERENCES contacts(id) ON DELETE SET NULL,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  -- No foreign key: messages may be cleaned up later, the receipt stays.
  message_id      UUID NOT NULL UNIQUE,
  contact_name    TEXT,
  phone           TEXT,
  received_at     TIMESTAMPTZ NOT NULL,
  amount          NUMERIC(12, 2),            -- as read from the image; NULL: could not be read
  image_url       TEXT,
  tag             TEXT CHECK (tag IN ('advance_paid', 'full_paid', 'partial_paid')),
  -- Not counted in the totals: the same receipt again / says failed or pending.
  excluded        TEXT CHECK (excluded IN ('repeat', 'failed')),
  -- From a registered lead (webinar / website). FALSE: "unmatched".
  matched         BOOLEAN NOT NULL DEFAULT FALSE,
  -- Set when a person changed the tag; it is then never changed automatically.
  edited_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  edited_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_screenshots_day_idx ON public.payment_screenshots (account_id, received_at);
CREATE INDEX IF NOT EXISTS payment_screenshots_contact_idx ON public.payment_screenshots (contact_id);
CREATE INDEX IF NOT EXISTS payment_screenshots_conversation_idx ON public.payment_screenshots (conversation_id);

CREATE TABLE IF NOT EXISTS public.payment_reports (
  account_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day          DATE NOT NULL,                -- the day in India (IST)
  path         TEXT NOT NULL,
  screenshots  INTEGER NOT NULL DEFAULT 0,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_id, day)
);

ALTER TABLE public.payment_screenshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_reports ENABLE ROW LEVEL SECURITY; -- no policy: server only

DROP POLICY IF EXISTS payment_screenshots_select ON public.payment_screenshots;
CREATE POLICY payment_screenshots_select ON public.payment_screenshots FOR SELECT TO authenticated
  USING (
    account_id = (SELECT public.my_account_id())
    AND (SELECT public.account_has_feature((SELECT public.my_account_id()), 'payments'))
    AND (SELECT public.my_area_level('payments')) >= 1
    -- A caller (086) sees the receipts of their own leads only.
    AND (NOT (SELECT public.my_caller_restricted())
         OR EXISTS (SELECT 1 FROM contacts ct WHERE ct.id = payment_screenshots.contact_id))
  );

REVOKE ALL ON public.payment_screenshots, public.payment_reports FROM anon, authenticated;
GRANT SELECT ON public.payment_screenshots TO authenticated;
GRANT ALL ON public.payment_screenshots, public.payment_reports TO service_role;

-- Private bucket: no storage policy, so only the server can open a file.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('payment-reports', 'payment-reports', FALSE, 52428800, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Joining a team by invite deletes the person's own (old) workspace, but
-- only when it holds no data. Receipts stay after their contact is
-- deleted, so they count as data. Same function as 109, two tables added.
-- ------------------------------------------------------------
-- Resolve the table names (account_invitations%ROWTYPE …) while the
-- function is validated, whatever the SQL editor's default search_path is.
SET search_path = public;

CREATE OR REPLACE FUNCTION public.redeem_invitation(
  p_token_hash TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_inv public.account_invitations%ROWTYPE;
  v_old_account_id UUID;
  v_old_account_owner UUID;
  v_has_other_members BOOLEAN;
  v_has_data BOOLEAN;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM account_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = '22023';
  END IF;
  IF v_inv.accepted_at IS NOT NULL AND NOT v_inv.multi_use THEN
    RAISE EXCEPTION 'Invitation has already been redeemed'
      USING ERRCODE = '22023';
  END IF;
  IF v_inv.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Invitation has expired' USING ERRCODE = '22023';
  END IF;

  SELECT p.account_id, a.owner_user_id
  INTO v_old_account_id, v_old_account_owner
  FROM profiles p
  JOIN accounts a ON a.id = p.account_id
  WHERE p.user_id = v_caller_id
  FOR UPDATE OF p, a;

  IF v_old_account_id IS NULL THEN
    RAISE EXCEPTION 'Caller has no profile' USING ERRCODE = '42501';
  END IF;

  IF v_old_account_id = v_inv.account_id THEN
    RAISE EXCEPTION 'You are already a member of this account'
      USING ERRCODE = '23505';
  END IF;

  IF v_old_account_owner <> v_caller_id THEN
    RAISE EXCEPTION 'You are already in a shared account; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE account_id = v_old_account_id
      AND user_id <> v_caller_id
  ) INTO v_has_other_members;

  IF v_has_other_members THEN
    RAISE EXCEPTION 'Your account has other members; remove them or transfer ownership before joining another account'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM contacts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM conversations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM broadcasts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_logs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_pending_executions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flows WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flow_runs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM pipelines WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM deals WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM message_templates WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM tags WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM custom_fields WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM contact_notes WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM whatsapp_config WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM api_keys WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM webhook_endpoints WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM quick_replies WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM notifications WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_configs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_documents WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_chunks WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_usage_log WHERE account_id = v_old_account_id
    -- Fork tables (journeys, callbacks, payments, …).
    UNION ALL SELECT 1 FROM carousel_configs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM button_clicks WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM journeys WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM journey_enrollments WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM journey_messages WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM lead_sync_sources WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM lead_sync_issues WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM callback_requests WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM account_custom_roles WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM payment_tracking WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM payment_records WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM callback_events WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM trash_items WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM payment_screenshots WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM payment_reports WHERE account_id = v_old_account_id
    LIMIT 1
  ) INTO v_has_data;

  IF v_has_data THEN
    RAISE EXCEPTION 'Your account already contains data; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  UPDATE profiles
  SET account_id = v_inv.account_id,
      account_role = v_inv.role,
      custom_role_id = v_inv.custom_role_id
  WHERE user_id = v_caller_id;

  IF v_inv.multi_use THEN
    -- Shared link: stays open for the next person until it expires.
    UPDATE account_invitations
    SET use_count = use_count + 1,
        last_used_at = NOW(),
        accepted_by_user_id = v_caller_id
    WHERE id = v_inv.id;
  ELSE
    UPDATE account_invitations
    SET accepted_at = NOW(),
        accepted_by_user_id = v_caller_id
    WHERE id = v_inv.id;
  END IF;

  DELETE FROM accounts WHERE id = v_old_account_id;

  RETURN v_inv.account_id;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(TEXT) TO authenticated;
