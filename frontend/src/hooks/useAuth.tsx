import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User, Session } from "@supabase/supabase-js";
import { toast } from "sonner";

// App-level roles the frontend understands.
// These are derived from your profiles.system_role enum (role_type).
type AppRole =
  | "Super Admin"
  | "admin"
  | "ciso"
  | "soc"
  | "auditor"
  | "operational"
  | "executive"
  | null;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole;
  isLoading: boolean;
  isManager: boolean; // Can create agents (admin or ciso)
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function withTimeout<T>(promise: Promise<T>, ms: number, label?: string): Promise<T> {
  let timeoutId: number | undefined;

  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error(`Timeout after ${ms}ms${label ? ` (${label})` : ""}`));
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isMountedRef = useRef(true);
  const hasInitializedRef = useRef(false);

  // Treat "Super Admin" the same as "admin" for management permissions.
  const isManager = role === "admin" || role === "Super Admin" || role === "ciso";

  // Map database system_role (role_type enum) to our internal AppRole.
  const mapSystemRoleToAppRole = (systemRole: string | null): AppRole => {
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

  // Fetch the user's role from the profiles.system_role column.
  const fetchUserRole = async (userId: string): Promise<AppRole> => {
    try {
      console.log("Fetching role from profiles.system_role for user:", userId);

      const { data, error } = await supabase
        .from("profiles")
        .select("system_role")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("Error fetching system_role from profiles:", error);
        return null;
      }

      const systemRole = (data as { system_role: string | null } | null)?.system_role ?? null;
      const appRole = mapSystemRoleToAppRole(systemRole);
      console.log("Resolved app role:", appRole, "from system_role:", systemRole);
      return appRole;
    } catch (err) {
      console.error("Error fetching role from profiles.system_role:", err);
      return null;
    }
  };

  /**
   * IMPORTANT (security): getSession() reads from local storage and may be stale.
   * We validate a session by calling getUser(), which checks the JWT with the backend.
   */
  const syncAuthState = async (currentSession: Session | null, event?: string) => {
    try {
      if (!isMountedRef.current) return;

      setSession(currentSession);

      if (!currentSession) {
        setUser(null);
        setRole(null);
        return;
      }

      // Optimistically keep the user from the session to avoid UI flicker
      // (auth.getUser() can time out when the tab is backgrounded).
      setUser(currentSession.user);

      // Avoid getting stuck in an infinite loading state if the network hangs.
      const { data: userData, error: userError } = await withTimeout(
        supabase.auth.getUser(),
        8000,
        "auth.getUser"
      );

      if (userError || !userData.user) {
        // Do NOT force sign-out on transient network/timeouts. Only a real SIGNED_OUT event
        // (or an actual null session) should clear auth state.
        console.warn("Session validation failed; preserving session", { userError, event });
        return;
      }

      setUser(userData.user);

      // TEMP: hard-wire Super Admin by email so you can work even if DB/RLS is misconfigured.
      let userRole: AppRole;
      if (userData.user.email === "superadmin@cyberx.com") {
        userRole = "Super Admin";
      } else {
        userRole = await withTimeout(fetchUserRole(userData.user.id), 8000, "fetchUserRole");
      }

      setRole(userRole);
    } catch (err) {
      if (!isMountedRef.current) return;
      // Same rule: do not sign out on transient failures (tab throttling, brief offline).
      console.error("Auth sync failed; preserving session", err);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        hasInitializedRef.current = true;
      }
    }
  };

  useEffect(() => {
    isMountedRef.current = true;

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        // Only a real sign-out should clear state immediately.
        if (event === "SIGNED_OUT") {
          setSession(null);
          setUser(null);
          setRole(null);
          return;
        }

        // Avoid flashing a full-screen loader for routine token refreshes / tab focus changes.
        // If we haven't initialized yet, keep loading; otherwise, sync in background.
        if (!hasInitializedRef.current) setIsLoading(true);
        await syncAuthState(currentSession, event);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      setIsLoading(true);
      await syncAuthState(currentSession, "INITIAL_SESSION");
    });

    return () => {
      isMountedRef.current = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      toast.error(error.message);
      throw error;
    }
    toast.success("Signed in successfully");
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      toast.error(error.message);
      throw error;
    }
    toast.success("Account created successfully! You can now sign in.");
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(error.message);
      throw error;
    }
    toast.success("Signed out successfully");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        isLoading,
        isManager,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
