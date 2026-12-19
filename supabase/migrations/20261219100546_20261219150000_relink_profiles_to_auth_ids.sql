/*
# Relink profiles to real Auth user ids

1. Why
- The testing-mode profile sync created `profiles` rows with random ids that do
  NOT match the corresponding `auth.users` ids. RLS ownership checks compare
  `auth.uid()` to `profiles.id`, so inserts that set `profile_id` (creating a
  guarantee) failed, and admin identity lookup by id missed. This broke saving
  guarantees for every account, including the admin.

2. What this does (data-preserving, idempotent)
- Rebuilds both foreign keys pointing at `profiles` so an id change on
  `profiles` cascades (they previously had no ON UPDATE action, which is why
  relinking by UPDATE was rejected).
- For each `auth.users` account whose email matches a `profiles` row with a
  different id, renames that profile row's id to the real auth user id. The
  cascade moves `guarantees.profile_id` and `bank_accounts.profile_id`
  automatically, so no reference is lost.
- If a row already exists under the real auth id, the old row is kept.

3. Security
- No RLS, grants, or policy changes. Data repair only.

4. Notes
- Safe to re-run: a second run finds no mismatched pairs and does nothing.
- Rows already keyed by the correct auth id are untouched.
- `guarantees_profile_id_fkey` keeps its existing ON DELETE SET NULL behavior
  and `bank_accounts_profile_id_fkey` keeps ON DELETE CASCADE; only the
  previously missing ON UPDATE CASCADE is added.
*/

ALTER TABLE public.guarantees DROP CONSTRAINT guarantees_profile_id_fkey;
ALTER TABLE public.guarantees
  ADD CONSTRAINT guarantees_profile_id_fkey
  FOREIGN KEY (profile_id) REFERENCES public.profiles(id)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.bank_accounts DROP CONSTRAINT bank_accounts_profile_id_fkey;
ALTER TABLE public.bank_accounts
  ADD CONSTRAINT bank_accounts_profile_id_fkey
  FOREIGN KEY (profile_id) REFERENCES public.profiles(id)
  ON DELETE CASCADE ON UPDATE CASCADE;

WITH pairs AS (
  SELECT u.id AS auth_id, p.id AS old_profile_id
  FROM auth.users u
  JOIN public.profiles p ON lower(p.email) = lower(u.email)
  WHERE p.id <> u.id
    AND NOT EXISTS (SELECT 1 FROM public.profiles real_p WHERE real_p.id = u.id)
)
UPDATE public.profiles p SET id = pairs.auth_id
FROM pairs
WHERE p.id = pairs.old_profile_id;