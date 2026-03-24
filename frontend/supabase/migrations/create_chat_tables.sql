-- =============================================================================
-- Chat history: conversations + conversation_messages
-- Run this in Supabase SQL Editor to create the full schema.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Conversations (one row per chat session)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text,
  topic text,
  selected_agent_ids text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Index for listing a user's conversations (history)
CREATE INDEX IF NOT EXISTS idx_conversations_user_id_updated_at
  ON public.conversations(user_id, updated_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Conversation messages (one row per message; message text in content)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender text NOT NULL,
  role text,
  content text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Index for loading messages of a conversation
CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation_id
  ON public.conversation_messages(conversation_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 3. Trigger: update conversations.updated_at when a message is added
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_conversation_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations
  SET updated_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_conversation_messages_updated_at ON public.conversation_messages;
CREATE TRIGGER trigger_conversation_messages_updated_at
  AFTER INSERT ON public.conversation_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_conversation_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;

-- Conversations: user can only see/insert/update/delete their own
DROP POLICY IF EXISTS "conversations_select_own" ON public.conversations;
CREATE POLICY "conversations_select_own"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "conversations_insert_own" ON public.conversations;
CREATE POLICY "conversations_insert_own"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "conversations_update_own" ON public.conversations;
CREATE POLICY "conversations_update_own"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "conversations_delete_own" ON public.conversations;
CREATE POLICY "conversations_delete_own"
  ON public.conversations FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Messages: user can only see/insert messages for conversations they own
DROP POLICY IF EXISTS "conversation_messages_select_own" ON public.conversation_messages;
CREATE POLICY "conversation_messages_select_own"
  ON public.conversation_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "conversation_messages_insert_own" ON public.conversation_messages;
CREATE POLICY "conversation_messages_insert_own"
  ON public.conversation_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "conversation_messages_update_own" ON public.conversation_messages;
CREATE POLICY "conversation_messages_update_own"
  ON public.conversation_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "conversation_messages_delete_own" ON public.conversation_messages;
CREATE POLICY "conversation_messages_delete_own"
  ON public.conversation_messages FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- Done. Tables: public.conversations, public.conversation_messages
-- Messages are stored in conversation_messages.content (one row per message).
-- -----------------------------------------------------------------------------
