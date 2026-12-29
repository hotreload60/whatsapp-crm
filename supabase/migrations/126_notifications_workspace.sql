-- ============================================================
-- 126: notifications belong to a person AND their workspace.
--
-- The policies (027) checked only the person, so someone moved to another
-- workspace could still read, and get live alerts for, the old one's
-- notifications. Now the row's account must be their current account too.
-- No row is changed. Rows are still created only by triggers and the
-- server. Idempotent, safe to re-run. Needs my_account_id() (114).
-- ============================================================

DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications FOR SELECT
  USING (user_id = (SELECT auth.uid()) AND account_id = (SELECT public.my_account_id()));

DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update ON public.notifications FOR UPDATE
  USING (user_id = (SELECT auth.uid()) AND account_id = (SELECT public.my_account_id()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND account_id = (SELECT public.my_account_id()));
