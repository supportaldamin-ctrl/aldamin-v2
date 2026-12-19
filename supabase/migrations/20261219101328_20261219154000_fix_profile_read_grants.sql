/*
# Fix profile read grants after RLS tightening

1. Why
- The previous migration removed the SELECT grant on `email`, `bank`, and
  `bank_account`, which the admin dashboard and the login lookup legitimately
  read, and blocked the admin dashboard from listing other users because the
  SELECT policy only allowed reading your own row.

2. Changes
- Grant authenticated SELECT on the non-sensitive profile columns
  (id, email, phone, display_name, bank, bank_account, created_at).
  `is_admin` stays ungranted — admin checks go through the SECURITY DEFINER
  function only.
- Extend the SELECT policy: admins may read all profiles (needed for the
  users table in the admin dashboard); everyone else reads only their own row.
  Write policies are unchanged and remain strictly own-row.

3. Security
- No anon access. No new writable columns. `is_admin` remains hidden.
*/

GRANT SELECT (id, email, phone, display_name, bank, bank_account, created_at)
ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "select_own_profile" ON public.profiles;
CREATE POLICY "select_own_profile"
ON public.profiles FOR SELECT
TO authenticated
USING (id = auth.uid() OR current_user_is_admin());