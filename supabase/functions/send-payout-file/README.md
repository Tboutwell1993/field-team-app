Deployed to Supabase as Edge Function `send-payout-file` (source kept in Supabase). Needs the secret RESEND_API_KEY.
Recipient: admin_settings.payout_email. Each send makes a payout_batches row (only the token's sha256 is stored);
the email's "Completed" button opens ../../paid/?b=<batch>#t=<token>, which calls get_payout_batch / complete_payout_batch.
