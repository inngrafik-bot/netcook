/* NETCOOK · Verbindung zu Supabase
   Beide Werte stehen im Supabase-Dashboard unter Project Settings → API.
   Der "anon public"-Schlüssel darf öffentlich im Code stehen; geschützt wird
   über die Zugriffsregeln in supabase/schema.sql.
   NIEMALS den "service_role"-Schlüssel hier eintragen. */
window.NETCOOK_CONFIG = {
  supabaseUrl: '',      // z.B. 'https://abcdefgh.supabase.co'
  supabaseAnonKey: ''   // beginnt meist mit 'eyJ...' oder 'sb_publishable_...'
};
