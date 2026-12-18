/*
# Allow temporary email-first profile synchronization

1. Purpose
- Let the verification-disabled testing flow read and create the profile row
  after Supabase Auth sign-up returns without a confirmed session.
- Keep email as the account identity and do not add phone-based authentication.

2. Modified Table
- `public.profiles`
  - Grant only the columns used by the temporary browser-side profile sync:
    `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, and
    `created_at` for reads; `email`, `phone`, and `display_name` for inserts;
    `phone` and `display_name` for updates.
  - No columns are added, removed, or changed.

3. Security
- The app's existing temporary no-session testing flow requires the `anon`
  role to perform these operations while `ENABLE_AUTH_VERIFICATION = false`.
- Recreate only the existing profile policies required for SELECT, INSERT, and
  UPDATE. They remain intentionally shared for this demo/testing deployment;
  production use must re-enable verification and tighten these policies.
- No DELETE privilege is granted and no admin-approval state is introduced.

4. Important Notes
- This migration is idempotent and preserves all existing profile data.
- The application still uses Supabase Auth for password validation.
- Set `ENABLE_AUTH_VERIFICATION = true` before production use and replace the
  temporary anonymous profile write path with verified-session access.
*/

GRANT SELECT (id, email, phone, display_name, bank, bank_account, created_at),
      INSERT (email, phone, display_name),
      UPDATE (phone, display_name)
ON public.profiles TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_profiles" ON public.profiles;
CREATE POLICY "anon_select_profiles" ON public.profiles FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_profiles" ON public.profiles;
CREATE POLICY "anon_insert_profiles" ON public.profiles FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_profiles" ON public.profiles;
CREATE POLICY "anon_update_profiles" ON public.profiles FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);