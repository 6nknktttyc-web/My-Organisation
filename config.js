/* Connexion à ta base Supabase (Project Settings → API).
   La clé « anon public » est faite pour être publique : tes données restent protégées
   par la connexion et les règles de sécurité (voir supabase/setup.sql).
   Laisse vide pour utiliser l'appli sans synchronisation (données sur l'appareil). */
window.APP_CONFIG = {
  supabaseUrl: 'https://zmlkmpvqwvgfnhhziwvg.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptbGttcHZxd3ZnZm5oaHppd3ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1NjI2MDMsImV4cCI6MjEwNjEzODYwM30.Jwks0qhuMqKBB-jCb-8fqECMQENKosKuSQqoMx6g1pE',
  // Clé publique des notifications (la clé privée reste dans Supabase)
  vapidPublicKey: 'BLXxzK3bsgrEkh_pWkWIdHEZANNLzQaRg7iNW6mk2nbXZO39QcqwYD-MHFas4GAJQBD9DhXjk4jb49HRdHCO34c',
};
