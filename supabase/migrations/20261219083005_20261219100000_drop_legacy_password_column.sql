/*
# Drop legacy password column from profiles

1. Purpose
- Authentication is fully handled by Supabase Auth. The legacy
  `profiles.password` column is a remnant of the old custom password system
  and is never read or written by the application.

2. Pre-drop verification (checked before applying)
- The column holds zero non-null values across all profile rows, so no data
  is lost by dropping it.
- No views or dependent objects reference the column.

3. Modified Table
- `public.profiles`
  - Removes the `password` (text, nullable) column. All other columns
    (`id`, `email`, `phone`, `display_name`, `bank`, `bank_account`,
    `created_at`) are untouched.

4. Security
- No RLS, policy, or grant changes. The column was never granted to any
  client role, so this removal only shrinks the schema.

5. Important Notes
- Re-running this migration is unnecessary; the new-project replay path is
  safe because no earlier migration in order defines it after this point.
- Passwords continue to live exclusively in Supabase Auth (`auth.users`).
*/

ALTER TABLE public.profiles DROP COLUMN IF EXISTS password;