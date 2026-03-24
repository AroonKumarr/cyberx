import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // 1. Handle CORS (So your frontend can talk to this)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 2. Setup the Admin Client (The "God Mode" client)
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // 3. Receive the Data (Including the new list of roles)
    // specific format: secondaryRoles = ["Operational", "CISO"]
    const { email, password, name, contact, joinedDate, jobTitle, systemRole, secondaryRoles } = await req.json()

    // ---------------------------------------------------------
    // A. Create the Login (Supabase Auth)
    // ---------------------------------------------------------
    const { data: user, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email,
      password: password,
      email_confirm: true, // Auto-confirm so they can login immediately
      user_metadata: { full_name: name }
    })

    if (authError) throw authError

    // ---------------------------------------------------------
    // B. Create the Main Profile (Your Manual Data)
    // ---------------------------------------------------------
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: user.user.id,          // Links to the Auth User
        email: email,
        full_name: name,
        contact: contact,
        visible_password: password, // Stored as text for you to see
        joined_date: joinedDate,    // Stored as text (e.g. "Feb 3, 2026")
        current_role: jobTitle,     // Stored as text (e.g. "Intern")
        system_role: systemRole     // The PRIMARY role (e.g. "Executive")
      })

    if (profileError) throw profileError

    // ---------------------------------------------------------
    // C. NEW: Assign Secondary Roles (The Loop)
    // ---------------------------------------------------------
    if (secondaryRoles && Array.isArray(secondaryRoles) && secondaryRoles.length > 0) {
      
      // Convert the list ["CISO", "Operational"] into database rows
      const roleRows = secondaryRoles.map((roleStr) => ({
        user_id: user.user.id,
        role: roleStr
      }))

      const { error: rolesError } = await supabaseAdmin
        .from('user_secondary_roles')
        .insert(roleRows)

      if (rolesError) {
        console.error("Error adding secondary roles:", rolesError)
        // We don't throw here, because the user IS created. We just log it.
      }
    }

    // ---------------------------------------------------------
    // D. Return Success
    // ---------------------------------------------------------
    return new Response(JSON.stringify(user), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})