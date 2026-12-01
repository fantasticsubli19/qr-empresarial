// Copia este archivo como config.js y completa los datos de tu proyecto.
// La anon/publishable key es pública por diseño: la seguridad depende de RLS.
// NUNCA coloques aquí la service_role key.
window.APP_CONFIG = {
  supabaseUrl: "https://TU-PROYECTO.supabase.co",
  supabaseAnonKey: "TU_SUPABASE_ANON_O_PUBLISHABLE_KEY",
  // URL de la Edge Function desplegada. El QR se crea con ?slug=IDENTIFICADOR
  redirectFunctionUrl: "https://TU-PROYECTO.supabase.co/functions/v1/redirect"
};
