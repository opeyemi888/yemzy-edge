import { createClient } from "@supabase/supabase-js";

// This is the EDGE project's public URL and publishable key.
// Publishable keys are intended for browser use; never put a service-role key here.
const supabaseUrl = "https://xurhxawjyzqfiboouoci.supabase.co";
const supabasePublishableKey = "sb_publishable_7MNTW1PeMm4gDeeAafbiFA_WdqB10wf";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
