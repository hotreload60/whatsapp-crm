-- ============================================================
-- 129: Everyone who got a broadcast has a chat in the Inbox.
--
-- The Inbox lists `conversations`. A broadcast is saved only on
-- broadcast_recipients, so a person who had never chatted was missing from
-- the list. The chat now opens when WhatsApp accepts the message (whichever
-- way the broadcast was sent), and once for the broadcasts already sent.
--
-- An existing chat is never touched: not moved, not unread, no new preview.
-- The message itself stays on broadcast_recipients
-- (src/lib/inbox/broadcast-messages.ts). Idempotent.
-- ============================================================

CREATE OR REPLACE FUNCTION public.broadcast_open_conversation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_at TIMESTAMPTZ := COALESCE(NEW.sent_at, NOW());
BEGIN
  INSERT INTO conversations (account_id, user_id, contact_id, last_message_text, last_message_at, created_at)
  SELECT b.account_id, b.user_id, c.id, 'Broadcast: ' || b.name, v_at, v_at
  FROM broadcasts b
  JOIN contacts c ON c.id = NEW.contact_id AND c.account_id = b.account_id
  WHERE b.id = NEW.broadcast_id
  ON CONFLICT (account_id, contact_id) DO NOTHING;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Never lose the record of a message that was sent.
  RAISE WARNING 'broadcast_open_conversation: %', SQLERRM;
  RETURN NULL;
END;
$$;
ALTER FUNCTION public.broadcast_open_conversation() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.broadcast_open_conversation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS broadcast_open_conversation_insert ON broadcast_recipients;
CREATE TRIGGER broadcast_open_conversation_insert
  AFTER INSERT ON broadcast_recipients
  FOR EACH ROW WHEN (NEW.whatsapp_message_id IS NOT NULL AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION public.broadcast_open_conversation();

DROP TRIGGER IF EXISTS broadcast_open_conversation_update ON broadcast_recipients;
CREATE TRIGGER broadcast_open_conversation_update
  AFTER UPDATE OF whatsapp_message_id ON broadcast_recipients
  FOR EACH ROW WHEN (NEW.whatsapp_message_id IS NOT NULL AND NEW.contact_id IS NOT NULL
                     AND NEW.whatsapp_message_id IS DISTINCT FROM OLD.whatsapp_message_id)
  EXECUTE FUNCTION public.broadcast_open_conversation();

-- Broadcasts already sent: one chat per person, dated and named after the
-- latest one they got.
INSERT INTO conversations (account_id, user_id, contact_id, last_message_text, last_message_at, created_at)
SELECT DISTINCT ON (b.account_id, r.contact_id)
       b.account_id, b.user_id, r.contact_id, 'Broadcast: ' || b.name,
       COALESCE(r.sent_at, r.created_at), COALESCE(r.sent_at, r.created_at)
FROM broadcast_recipients r
JOIN broadcasts b ON b.id = r.broadcast_id
JOIN contacts c ON c.id = r.contact_id AND c.account_id = b.account_id
WHERE r.whatsapp_message_id IS NOT NULL
ORDER BY b.account_id, r.contact_id, COALESCE(r.sent_at, r.created_at) DESC
ON CONFLICT (account_id, contact_id) DO NOTHING;
