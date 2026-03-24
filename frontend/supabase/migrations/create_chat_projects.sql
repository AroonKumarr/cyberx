-- =============================================================================
-- Projects: high-level containers above chat_groups
-- Run this once in Supabase SQL Editor.
-- =============================================================================

-- 1. chat_projects: one row per project created by a user
CREATE TABLE IF NOT EXISTS public.chat_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Index: list projects for a user
CREATE INDEX IF NOT EXISTS idx_chat_projects_owner_id_created_at
  ON public.chat_projects(owner_id, created_at DESC);

-- 2. Link existing chat_groups to projects (optional per group)
ALTER TABLE public.chat_groups
  ADD COLUMN IF NOT EXISTS project_id uuid
    REFERENCES public.chat_projects(id) ON DELETE SET NULL;

-- Index: load groups by project
CREATE INDEX IF NOT EXISTS idx_chat_groups_project_id_created_at
  ON public.chat_groups(project_id, created_at DESC);

-- 3. Trigger to keep chat_projects.updated_at fresh
CREATE OR REPLACE FUNCTION public.set_chat_project_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_chat_projects_updated_at ON public.chat_projects;
CREATE TRIGGER trigger_chat_projects_updated_at
  BEFORE UPDATE ON public.chat_projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_chat_project_updated_at();

-- =============================================================================
-- 4. Grants (so 'authenticated' role can use the tables under RLS)
-- =============================================================================
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_projects TO authenticated;

-- chat_groups already have grants from previous migrations; ensure nothing missing
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_groups TO authenticated;

-- =============================================================================
-- 5. Row Level Security (RLS)
-- =============================================================================
ALTER TABLE public.chat_projects ENABLE ROW LEVEL SECURITY;

-- Drop any old policies if they exist (safe to run multiple times)
DROP POLICY IF EXISTS "chat_projects_select_own" ON public.chat_projects;
DROP POLICY IF EXISTS "chat_projects_insert_own" ON public.chat_projects;
DROP POLICY IF EXISTS "chat_projects_update_own" ON public.chat_projects;
DROP POLICY IF EXISTS "chat_projects_delete_own" ON public.chat_projects;

-- Only see your own projects
CREATE POLICY "chat_projects_select_own"
  ON public.chat_projects FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

-- Only insert projects for yourself
CREATE POLICY "chat_projects_insert_own"
  ON public.chat_projects FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

-- Only update your own projects
CREATE POLICY "chat_projects_update_own"
  ON public.chat_projects FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Only delete your own projects
CREATE POLICY "chat_projects_delete_own"
  ON public.chat_projects FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- NOTE: chat_groups already enforce owner_id = auth.uid() via their own RLS.
-- The project_id column is purely relational metadata and does not relax security.

