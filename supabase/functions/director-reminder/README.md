Edge Function `director-reminder` (source kept in Supabase): "Time to Move the Needle" email to directors (admins.role='director').
Data from SQL function director_digest(). pg_cron job `director-reminder` runs 13:00 and 14:00 UTC on the 1st and 15th and only fires at 8 AM Central.
Auth: header x-reminder-key = app_secrets.reminder_key. Body {"to": "<admin email>"} sends one sample.
