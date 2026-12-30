export const appConfig = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || "http://localhost:8787").replace(/\/+$/, ""),
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || "").trim(),
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim(),
};

export const isSupabaseConfigured = Boolean(appConfig.supabaseUrl && appConfig.supabaseAnonKey);

