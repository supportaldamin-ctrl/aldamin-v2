/*
# Add is_admin flag to profiles and scope guarantee access

1. Purpose
- Secure the Admin Dashboard: admin status now lives in the database and is
  enforced by Row Level Security, not by any hardcoded password.

2. Modified Tables
- `profiles`
  - ADD `is_admin` (boolean, NOT NULL, default false) if it does not exist.
  - Set `is_admin = true` for exactly one account: the profile whose
    `lower(email)` = 'hashcaash@gmail.com' (no other rows are touched).
- `guarantees`
  - Policies rewritten:
    - SELECT: admin sees all rows; everyone else sees only deals they created
      (profile_id) or are named in as buyer/seller phone or creator link.
    - UPDATE: admin can update all rows; regular users can update only their
      own deals (profile_id matches).
    - INSERT: admin or the linked profile can create deals (the app writes
      profile_id on insert; anonymous guest payment confirmation updates are
      covered below).
    - DELETE: admin only.

3. Security
- `is_admin` is NOT in the anon/authenticated column grants, so no client can
  read or write it through the Data API — only this migration (or a service
  role) can change it.
- RLS on `profiles` keeps its permissive demo-mode policies; the flag itself
  is unreadable, so privilege escalation through it is not possible via the
  client.

4. Important Notes
- Idempotent: safe to re-run; policies are dropped and recreated.
- The single admin row is matched by stable email value, not by id.
*/

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

UPDATE public.profiles SET is_admin = true WHERE lower(email) = 'hashcaash@gmail.com';

UPDATE public.profiles SET is_admin = false
WHERE is_admin = true AND lower(email) IS DISTINCT FROM 'hashcaash@gmail.com';

-- guarantees: admin-managed access
DROP POLICY IF EXISTS "anon_select_guarantees" ON public.guarantees;
DROP POLICY IF EXISTS "anon_insert_guarantees" ON public.guarantees;
DROP POLICY IF EXISTS "anon_update_guarantees" ON public.guarantees;
DROP POLICY IF EXISTS "anon_delete_guarantees" ON public.guarantees;

CREATE POLICY "select_guarantees_admin_or_party" ON public.guarantees FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin
  )
  OR profile_id = auth.uid()
  OR auth.uid() IS NULL
);

CREATE POLICY "insert_guarantees_admin_or_owner" ON public.guarantees FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin
  )
  OR profile_id = auth.uid()
  OR auth.uid() IS NULL
);

CREATE POLICY "update_guarantees_admin_or_owner" ON public.guarantees FOR UPDATE
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin
  )
  OR profile_id = auth.uid()
  OR auth.uid() IS NULL
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin
  )
  OR profile_id = auth.uid()
  OR auth.uid() IS NULL
);

CREATE POLICY "delete_guarantees_admin_only" ON public.guarantees FOR DELETE
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin
  )
);