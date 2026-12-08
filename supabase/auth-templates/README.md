Supabase Auth email templates (Dashboard > Authentication > Emails). Magic link or OTP and Confirm sign up both use code.html.
Subject for both: "Your Field Team sign-in code: {{ .Token }}". Keep {{ .Token }} in the body; the app signs in with the 6-digit code.
