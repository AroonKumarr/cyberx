-- =============================================================================
-- Group Chat: chat_groups + link to conversations
-- Run this once in Supabase SQL Editor.
-- =============================================================================

-- 1. chat_groups: one row per group created by a user
CREATE TABLE IF NOT EXISTS public.chat_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  -- ids of active agents in this group (frontend controls meaning)
  selected_agent_ids text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Index: list groups for a user
CREATE INDEX IF NOT EXISTS idx_chat_groups_owner_id_created_at
  ON public.chat_groups(owner_id, created_at DESC);

-- 2. Link existing conversations to groups (optional per-conversation)
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS group_id uuid
    REFERENCES public.chat_groups(id) ON DELETE CASCADE;

-- Index: load conversations by group
CREATE INDEX IF NOT EXISTS idx_conversations_group_id_updated_at
  ON public.conversations(group_id, updated_at DESC);

-- 3. Trigger to keep chat_groups.updated_at fresh
CREATE OR REPLACE FUNCTION public.set_chat_group_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_chat_groups_updated_at ON public.chat_groups;
CREATE TRIGGER trigger_chat_groups_updated_at
  BEFORE UPDATE ON public.chat_groups
  FOR EACH ROW
  EXECUTE FUNCTION public.set_chat_group_updated_at();

-- =============================================================================
-- 4. Grants (so 'authenticated' role can use the tables under RLS)
-- =============================================================================
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_groups TO authenticated;

-- conversations already have grants from your existing migrations;
-- this just ensures nothing is missing
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;

-- =============================================================================
-- 5. Row Level Security (RLS)
-- =============================================================================
ALTER TABLE public.chat_groups ENABLE ROW LEVEL SECURITY;

-- Drop any old policies if they exist (safe to run multiple times)
DROP POLICY IF EXISTS "chat_groups_select_own" ON public.chat_groups;
DROP POLICY IF EXISTS "chat_groups_insert_own" ON public.chat_groups;
DROP POLICY IF EXISTS "chat_groups_update_own" ON public.chat_groups;
DROP POLICY IF EXISTS "chat_groups_delete_own" ON public.chat_groups;

-- Only see your own groups
CREATE POLICY "chat_groups_select_own"
  ON public.chat_groups FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

-- Only insert groups for yourself
CREATE POLICY "chat_groups_insert_own"
  ON public.chat_groups FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

-- Only update your own groups
CREATE POLICY "chat_groups_update_own"
  ON public.chat_groups FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Only delete your own groups
CREATE POLICY "chat_groups_delete_own"
  ON public.chat_groups FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- NOTE: conversations RLS already enforces user_id = auth.uid()
-- so attaching group_id does NOT change security there.

