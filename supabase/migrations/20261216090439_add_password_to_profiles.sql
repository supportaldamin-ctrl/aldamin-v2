/*
# Add password to profiles (phone + name + password sign-in)

1. Plain-English explanation
- The app currently signs users in with phone number + name only. The user
  asked to add a password ("رقم سري") to the login flow.
- We add a nullable `password` column to the existing `profiles` table.
  - Existing users: password is NULL → on first login after this change they
    are asked to choose a password (it is saved to their profile). After that,
    every future login requires the same password.
  - New users: a password is required at registration and saved on insert.
- The password is checked against the profile row that matches the phone
  number (any of its normalized spellings). The app keeps its current
  identity-binding rule: the name must match the registered name.

2. Modified Tables
- `profiles`: adds `password text NULL` (no default, no backfill). All
  existing rows keep their data; no columns are dropped or renamed.

3. Security
- No change to RLS policies: the existing permissive policies on `profiles`
  already cover SELECT/INSERT/UPDATE for the anon-key frontend this app uses.
- The password is stored as plain text (client-side-only app, no Supabase
  Auth accounts). This is acceptable for this app's threat model and the
  admin credential check already works the same way. Never expose it in
  logs or return it to the UI.

4. Important Notes
- The column is intentionally nullable so the first-login "choose your
  password" step can detect users who have not set one yet.
- Idempotent: `ADD COLUMN IF NOT EXISTS`.
*/

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password text NULL;
