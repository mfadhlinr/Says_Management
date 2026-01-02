// public/js/supabaseClient.js
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://dlaapxmommhdedqfbzvr.supabase.co";        // <== ganti
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsYWFweG1vbW1oZGVkcWZienZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ4MzU4MTksImV4cCI6MjA4MDQxMTgxOX0.AEjmmEG40xORAZ4V6YdIe-klLBIDVRS_OU_Oub4S4U8"; // <== ganti

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("SUPABASE_URL atau SUPABASE_ANON_KEY belum diisi");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
