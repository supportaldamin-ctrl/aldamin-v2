/*
# Make legacy profiles.password column optional

1. Purpose
- Passwords moved to Supabase Auth; the old `profiles.password` column is no
  longer written by the app but still carries NOT NULL, so any profile insert
  without it fails with error 23502 ("null value in column password").

2. Modified Table
- `public.profiles`
  - Drop the NOT NULL constraint on `password`. The column and all its data
    are kept untouched; only the requirement to always supply a value is
    removed.

3. Security
- No privilege, policy, or RLS change. The column is not granted to any
  client role, so nothing new becomes readable or writable by the app.

4. Important Notes
- This migration is idempotent and preserves all existing profile data.
- No destructive operation: the column is neither dropped nor renamed.
*/

ALTER TABLE public.profiles ALTER COLUMN password DROP NOT NULL;