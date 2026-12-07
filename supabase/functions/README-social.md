social-sync: every 15 min (pg_cron) or "Check for new comments now" on the director Social tab. verify_jwt off; checks x-sync-key against app_secrets or a director sign-in.
social-connect: director-only. Facebook Login code exchange (saves Page + linked Instagram accounts), add_youtube, set_brand, enable, disconnect.
Secrets (Supabase > Edge Functions > Secrets): META_APP_ID, META_APP_SECRET, YOUTUBE_API_KEY.
Meta app redirect URI: https://tboutwell1993.github.io/field-team-app/director/
