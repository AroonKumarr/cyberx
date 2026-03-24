import type { Database } from "./types";
import { supabase } from "@/integrations/supabase/client";

// Allies module now reuses the main CyberX Supabase client so that
// authentication and sessions are fully unified across the app.
export const alliesSupabase = supabase as unknown as import("@supabase/supabase-js").SupabaseClient<Database>;
