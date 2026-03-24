-- Enable RLS on user_secondary_roles table if not already enabled
ALTER TABLE public.user_secondary_roles ENABLE ROW LEVEL SECURITY;

-- Helper function to check if user is admin or super admin based on profiles.system_role
CREATE OR REPLACE FUNCTION public.is_admin_or_super_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = _user_id
      AND system_role IN ('Super Admin', 'Admin')
  )
$$;

-- Drop existing policies if they exist (to allow re-running this migration)
DROP POLICY IF EXISTS "Admins can view all secondary roles" ON public.user_secondary_roles;
DROP POLICY IF EXISTS "Admins can insert secondary roles" ON public.user_secondary_roles;
DROP POLICY IF EXISTS "Admins can update secondary roles" ON public.user_secondary_roles;
DROP POLICY IF EXISTS "Admins can delete secondary roles" ON public.user_secondary_roles;

-- RLS Policies for user_secondary_roles table

-- Allow admins/super admins to view all secondary roles
CREATE POLICY "Admins can view all secondary roles"
ON public.user_secondary_roles
FOR SELECT
TO authenticated
USING (public.is_admin_or_super_admin(auth.uid()));

-- Allow admins/super admins to insert secondary roles
CREATE POLICY "Admins can insert secondary roles"
ON public.user_secondary_roles
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

-- Allow admins/super admins to update secondary roles
CREATE POLICY "Admins can update secondary roles"
ON public.user_secondary_roles
FOR UPDATE
TO authenticated
USING (public.is_admin_or_super_admin(auth.uid()))
WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

-- Allow admins/super admins to delete secondary roles
CREATE POLICY "Admins can delete secondary roles"
ON public.user_secondary_roles
FOR DELETE
TO authenticated
USING (public.is_admin_or_super_admin(auth.uid()));
