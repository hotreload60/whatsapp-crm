-- ============================================================
-- 125: hide a payment screenshot from the Daily report (a test, a wrong
-- image). One more allowed value in payment_screenshots.excluded.
--
-- The row stays: deleted, it would be added again from the chat the next
-- time the day is opened. No row is changed. Idempotent, safe to re-run.
-- ============================================================

ALTER TABLE public.payment_screenshots DROP CONSTRAINT IF EXISTS payment_screenshots_excluded_check;
ALTER TABLE public.payment_screenshots ADD CONSTRAINT payment_screenshots_excluded_check
  CHECK (excluded IN ('repeat', 'failed', 'hidden'));
