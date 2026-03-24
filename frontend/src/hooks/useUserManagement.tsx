import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuditLog } from "@/hooks/useAuditLog";
import { toast } from "sonner";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// App-level role codes already used across the UI.
type AppRoleCode = "Super Admin" | "admin" | "ciso" | "operational" | "executive" | "soc" | "auditor";
type DbAppRole = Database["public"]["Enums"]["app_role"];

// Payload from the Add User dialog
export interface CreateUserPayload {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  persona: string;
  role: DbAppRole; // Accept DbAppRole to match dialog interface
  secondary_roles: string[]; // Array of role_type enum values (e.g., ["CISO", "Operational"])
  is_active: boolean;
}

export interface UpdateUserPayload {
  user_id: string;
  full_name: string;
  phone?: string;
  persona: string;
  role: DbAppRole; // Accept DbAppRole to match dialog interface
  secondary_roles: string[]; // Array of role_type enum values
  is_active: boolean;
  password?: string;
}

// Shape consumed by UserManagement page
export interface UserWithRole {
  // profiles.id (and also auth user id via FK)
  id: string;
  // Kept for backwards compatibility with components expecting user_id
  user_id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  persona: string | null;
  is_active: boolean;
  role: AppRoleCode | null;
  secondary_roles: string[]; // Array of role_type enum values from user_secondary_roles
  created_at: string;
}

// Map internal app role codes to your profiles.system_role enum values
const appRoleToSystemRole = (role: DbAppRole | AppRoleCode): string => {
  switch (role) {
    case "Super Admin":
      return "Super Admin";
    case "admin":
      return "Admin";
    case "ciso":
      return "CISO";
    case "operational":
      return "Operational";
    case "executive":
      return "Executive";
    case "soc":
      return "SOC (Legacy)";
    case "auditor":
      return "Auditor (Legacy)";
    default:
      return "No Role";
  }
};

// Map profiles.system_role back to app role codes for the UI
const systemRoleToAppRole = (systemRole: string | null): AppRoleCode | null => {
  switch (systemRole) {
    case "Super Admin":
      return "Super Admin";
    case "Admin":
      return "admin";
    case "CISO":
      return "ciso";
    case "Operational":
      return "operational";
    case "Executive":
      return "executive";
    case "SOC (Legacy)":
      return "soc";
    case "Auditor (Legacy)":
      return "auditor";
    default:
      return null;
  }
};

export function useUserManagement() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { canViewAllUsers, isAdmin } = usePermissions();
  const { logAction } = useAuditLog();

  // Use a separate, non-persistent Supabase client for creating users so that
  // the Super Admin's current session is NOT switched to the new user.
  const ephemeralSupabase = createClient<Database>(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
    {
      auth: {
        persistSession: false,
        storageKey: "sb-ephemeral-admin",
      },
    }
  );

  // Fetch all users from profiles table (Admin only)
  const {
    data: users = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["users-with-roles"],
    queryFn: async () => {
      if (!canViewAllUsers) {
        return [];
      }

      // Fetch profiles
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });

      if (profilesError) throw profilesError;

      // Fetch secondary roles for all users
      const { data: secondaryRoles, error: secondaryRolesError } = await supabase
        .from("user_secondary_roles")
        .select("user_id, role");

      if (secondaryRolesError) throw secondaryRolesError;

      // Group secondary roles by user_id
      const secondaryRolesByUser: Record<string, string[]> = {};
      (secondaryRoles || []).forEach((sr: any) => {
        if (!secondaryRolesByUser[sr.user_id]) {
          secondaryRolesByUser[sr.user_id] = [];
        }
        secondaryRolesByUser[sr.user_id].push(sr.role);
      });

      const usersWithRoles: UserWithRole[] = (profiles || []).map((profile: any) => ({
        id: profile.id,
        user_id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        phone: profile.contact ?? null,
        persona: profile.persona ?? null,
        is_active: true, // no is_active column; treat all as active for now
        role: systemRoleToAppRole(profile.system_role ?? null),
        secondary_roles: secondaryRolesByUser[profile.id] || [],
        created_at: profile.created_at,
      }));

      return usersWithRoles;
    },
    enabled: !!user && canViewAllUsers,
  });

  // Create new user: create auth account + insert into profiles with visible_password
  const createUserMutation = useMutation({
    mutationFn: async (payload: CreateUserPayload) => {
      if (!isAdmin) {
        throw new Error("Only admins can create users");
      }

      console.log("createUserMutation received payload:", payload); // Debug log
      console.log("Secondary roles:", payload.secondary_roles); // Debug log

      // 1) Create auth user so they can log in
      const { data: signUpData, error: signUpError } = await ephemeralSupabase.auth.signUp({
        email: payload.email,
        password: payload.password,
      });

      if (signUpError || !signUpData.user) {
        throw new Error(signUpError?.message || "Failed to create auth user");
      }

      const userId = signUpData.user.id;

      // 2) Insert into profiles with plain-text visible_password (as requested)
      const now = new Date();
      const joinedDate = now.toISOString().split("T")[0]; // simple YYYY-MM-DD string
      const systemRole = appRoleToSystemRole(payload.role);

      const { error: profileError } = await supabase.from("profiles").insert({
        id: userId,
        full_name: payload.full_name,
        contact: payload.phone ?? "",
        email: payload.email,
        visible_password: payload.password,
        joined_date: joinedDate,
        current_role: systemRole,
        system_role: systemRole,
        persona: payload.persona,
      });

      if (profileError) {
        throw new Error(profileError.message || "Failed to create profile");
      }

      // 3) Insert secondary roles if any
      console.log("Checking secondary roles:", payload.secondary_roles, "Length:", payload.secondary_roles?.length); // Debug log
      if (payload.secondary_roles && Array.isArray(payload.secondary_roles) && payload.secondary_roles.length > 0) {
        const secondaryRolesToInsert = payload.secondary_roles.map((role) => ({
          user_id: userId,
          role: role, // role_type enum value (e.g., "CISO", "Operational")
        }));

        console.log("Inserting secondary roles:", secondaryRolesToInsert); // Debug log

        const { error: secondaryRolesError } = await supabase
          .from("user_secondary_roles")
          .insert(secondaryRolesToInsert);

        if (secondaryRolesError) {
          console.error("Error inserting secondary roles:", secondaryRolesError); // Debug log
          throw new Error(secondaryRolesError.message || "Failed to create secondary roles");
        }
        console.log("Secondary roles inserted successfully"); // Debug log
      } else {
        console.log("No secondary roles to insert"); // Debug log
      }

      return { user_id: userId, system_role: systemRole };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["users-with-roles"] });
      logAction({
        action: "user.create",
        resourceType: "user",
        resourceId: data.user_id,
        details: { message: "User created via admin panel" },
      });
      toast.success("User created successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create user");
    },
  });

  // Update user profile (name, phone, role, and optionally visible_password)
  const updateUserMutation = useMutation({
    mutationFn: async (payload: UpdateUserPayload) => {
      if (!isAdmin) {
        throw new Error("Only admins can update users");
      }

      const systemRole = appRoleToSystemRole(payload.role);

      const update: any = {
        full_name: payload.full_name,
        contact: payload.phone ?? "",
        current_role: systemRole,
        system_role: systemRole,
      };

      if (payload.password && payload.password.length > 0) {
        update.visible_password = payload.password;
      }

      if (payload.persona && payload.persona.length > 0) {
        update.persona = payload.persona;
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .update(update)
        .eq("id", payload.user_id);

      if (profileError) throw profileError;

      // Update secondary roles: delete all existing, then insert new ones
      // Delete all existing secondary roles for this user
      const { error: deleteError } = await supabase
        .from("user_secondary_roles")
        .delete()
        .eq("user_id", payload.user_id);

      if (deleteError) throw deleteError;

      // Insert new secondary roles if any
      if (payload.secondary_roles && payload.secondary_roles.length > 0) {
        const secondaryRolesToInsert = payload.secondary_roles.map((role) => ({
          user_id: payload.user_id,
          role: role, // role_type enum value
        }));

        const { error: insertError } = await supabase
          .from("user_secondary_roles")
          .insert(secondaryRolesToInsert);

        if (insertError) throw insertError;
      }

      return payload;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["users-with-roles"] });
      logAction({
        action: "user.update",
        resourceType: "user",
        resourceId: data.user_id,
        details: { message: "User updated via admin panel" },
      });
      toast.success("User updated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update user");
    },
  });

  // Delete user: remove profile; auth user removal can be added later via edge function if needed
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      if (!isAdmin) {
        throw new Error("Only admins can delete users");
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .delete()
        .eq("id", userId);

      if (profileError) {
        throw new Error(profileError.message || "Failed to delete user profile");
      }

      return userId;
    },
    onSuccess: (userId) => {
      queryClient.invalidateQueries({ queryKey: ["users-with-roles"] });
      logAction({
        action: "user.delete",
        resourceType: "user",
        resourceId: userId,
        details: { message: "User deleted via admin panel" },
      });
      toast.success("User deleted successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete user");
    },
  });

  return {
    users,
    isLoading,
    error,
    // Role assign/remove is now handled by editing the user (system_role), not a separate table.
    assignRole: () => {},
    removeRole: () => {},
    createUser: createUserMutation.mutateAsync,
    updateUser: updateUserMutation.mutateAsync,
    deleteUser: deleteUserMutation.mutateAsync,
    isAssigning: false,
    isRemoving: false,
    isCreating: createUserMutation.isPending,
    isUpdating: updateUserMutation.isPending,
    isDeleting: deleteUserMutation.isPending,
    canManageUsers: isAdmin,
  };
}
