-- =============================================================================
-- Fix 403 on conversation_messages: ensure grants and RLS policies allow
-- authenticated users to SELECT/INSERT their own conversation messages.
-- Run this in Supabase SQL Editor.
-- =============================================================================

-- 1. Grant table usage to authenticated role (required for RLS to apply)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_messages TO authenticated;

-- 2. Ensure RLS is enabled
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;

-- 3. Drop and recreate message policies (in case they were missing or wrong)
DROP POLICY IF EXISTS "conversation_messages_select_own" ON public.conversation_messages;
DROP POLICY IF EXISTS "conversation_messages_insert_own" ON public.conversation_messages;
DROP POLICY IF EXISTS "conversation_messages_update_own" ON public.conversation_messages;
DROP POLICY IF EXISTS "conversation_messages_delete_own" ON public.conversation_messages;

-- SELECT: user can see messages only for conversations they own
CREATE POLICY "conversation_messages_select_own"
  ON public.conversation_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_messages.conversation_id
        AND c.user_id = auth.uid()
    )
  );

-- INSERT: user can insert messages only into conversations they own
CREATE POLICY "conversation_messages_insert_own"
  ON public.conversation_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_messages.conversation_id
        AND c.user_id = auth.uid()
    )
  );

-- UPDATE
CREATE POLICY "conversation_messages_update_own"
  ON public.conversation_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_messages.conversation_id
        AND c.user_id = auth.uid()
    )
  );

-- DELETE
CREATE POLICY "conversation_messages_delete_own"
  ON public.conversation_messages FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_messages.conversation_id
        AND c.user_id = auth.uid()
    )
  );

-- 4. Conversations policies (ensure grants)
DROP POLICY IF EXISTS "conversations_select_own" ON public.conversations;
DROP POLICY IF EXISTS "conversations_insert_own" ON public.conversations;
DROP POLICY IF EXISTS "conversations_update_own" ON public.conversations;
DROP POLICY IF EXISTS "conversations_delete_own" ON public.conversations;

CREATE POLICY "conversations_select_own"
  ON public.conversations FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "conversations_insert_own"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "conversations_update_own"
  ON public.conversations FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "conversations_delete_own"
  ON public.conversations FOR DELETE TO authenticated
  USING (user_id = auth.uid());
