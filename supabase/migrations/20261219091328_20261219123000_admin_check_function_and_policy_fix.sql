/*
# Fix admin policy privilege error and keep party visibility

1. Purpose
- After scoping guarantees, every client query failed with 42501 "permission
  denied for table profiles": the RLS policies referenced `profiles.is_admin`
  inline, but that column is intentionally not granted to app roles. Fix by
  moving the admin check into a SECURITY DEFINER function the policies call,
  so the column itself stays hidden from clients.

2. New Functions
- `public.current_user_is_admin()` (returns boolean, SECURITY DEFINER,
  STABLE, fixed search_path): true only when the caller's auth.uid() matches
  a profile with is_admin = true. EXECUTE granted to anon + authenticated;
  revoked from PUBLIC otherwise.

3. Modified Policies (guarantees, recreated)
- SELECT / INSERT / UPDATE / DELETE use `current_user_is_admin()` instead of
  the inline profiles subquery.
- Party visibility preserved: authenticated users also see deals where their
  registered phone matches buyer_phone/seller_phone, plus their own
  profile_id rows; guests (not signed in) keep access so shared-link payment
  keeps working. DELETE stays admin-only.

4. Security
- `profiles.is_admin` remains ungranted to anon/authenticated — the function
  encapsulates the check and cannot be used to escalate privileges.
- No table data is modified.

5. Important Notes
- Idempotent: policies are dropped and recreated.
*/

CREATE OR REPLACE FUNCTION public.current_user_is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_admin
  );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_is_admin() TO anon, authenticated;

DROP POLICY IF EXISTS "select_guarantees_admin_or_party" ON public.guarantees;
DROP POLICY IF EXISTS "insert_guarantees_admin_or_owner" ON public.guarantees;
DROP POLICY IF EXISTS "update_guarantees_admin_or_owner" ON public.guarantees;
DROP POLICY IF EXISTS "delete_guarantees_admin_only" ON public.guarantees;

CREATE POLICY "select_guarantees_admin_or_party" ON public.guarantees FOR SELECT
TO anon, authenticated
USING (
  public.current_user_is_admin()
  OR auth.uid() IS NULL
  OR profile_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles me
    WHERE me.id = auth.uid()
      AND me.phone IS NOT NULL
      AND me.phone IN (guarantees.buyer_phone, guarantees.seller_phone)
  )
);

CREATE POLICY "insert_guarantees_admin_or_owner" ON public.guarantees FOR INSERT
TO anon, authenticated
WITH CHECK (
  public.current_user_is_admin()
  OR auth.uid() IS NULL
  OR profile_id = auth.uid()
);

CREATE POLICY "update_guarantees_admin_or_owner" ON public.guarantees FOR UPDATE
TO anon, authenticated
USING (
  public.current_user_is_admin()
  OR auth.uid() IS NULL
  OR profile_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.profiles me
    WHERE me.id = auth.uid()
      AND me.phone IS NOT NULL
      AND me.phone IN (guarantees.buyer_phone, guarantees.seller_phone)
  )
)
WITH CHECK (
  public.current_user_is_admin()
  OR auth.uid() IS NULL
  OR profile_id = auth.uid()
);

CREATE POLICY "delete_guarantees_admin_only" ON public.guarantees FOR DELETE
TO anon, authenticated
USING (public.current_user_is_admin());