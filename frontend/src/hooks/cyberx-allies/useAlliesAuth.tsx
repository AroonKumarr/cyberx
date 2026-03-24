import type { User, Session } from "@supabase/supabase-js";
import { useAuth } from "@/hooks/useAuth";

// Legacy Allies roles kept for type-compatibility with existing components.
type AlliesAppRole = "admin" | "vciso" | "soc_analyst";

export interface AlliesAuthContextType {
  user: User | null;
  session: Session | null;
  role: AlliesAppRole | null;
  loading: boolean;
  signUp: (email: string, password: string, displayName?: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

// The Allies module now piggybacks on the main CyberX auth context.
export function useAlliesAuth(): AlliesAuthContextType {
  const { user, session, role, isLoading, signIn, signUp, signOut } = useAuth();

  // Map global CyberX roles to the simplified Allies roles.
  const mappedRole: AlliesAppRole | null =
    role === "admin" || role === "Super Admin"
      ? "admin"
      : role === "ciso"
      ? "vciso"
      : role === "soc"
      ? "soc_analyst"
      : null;

  return {
    user,
    session: session as Session | null,
    role: mappedRole,
    loading: isLoading,
    signUp: async (email: string, password: string, displayName?: string) => {
      try {
        await signUp(email, password, displayName ?? "");
        return { error: null };
      } catch (err) {
        return { error: err as Error };
      }
    },
    signIn: async (email: string, password: string) => {
      try {
        await signIn(email, password);
        return { error: null };
      } catch (err) {
        return { error: err as Error };
      }
    },
    signOut,
  };
}

// Backwards-compat: dummy provider so existing imports still type-check.
// It simply renders children because real state comes from the main AuthProvider.
export function AlliesAuthProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
