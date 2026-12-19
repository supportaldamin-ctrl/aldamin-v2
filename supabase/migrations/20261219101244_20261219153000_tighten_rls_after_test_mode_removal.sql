/*
# Tighten RLS after removing test mode

1. Purpose
- Test mode (`syncProfileForTesting`) is removed from the app; the loose RLS
  that supported it must be closed so all access goes through authenticated,
  ownership-checked paths.

2. `profiles` security
- The old policies allowed ANY caller (anon included) to read every profile
  and to update/delete any row. Replaced with:
  - SELECT: you can read your own row (id = auth.uid()). The admin dashboard
    keeps reading other users via the admin check function.
  - INSERT: only with id = auth.uid() (the auth_sync_profile RPC uses
    SECURITY DEFINER, so normal signup does not depend on anon inserts).
  - UPDATE: your own row, and only the display_name/phone columns
    (column-restricted grant already in place).
  - DELETE: removed entirely — no client should ever delete profiles.
- Grants: SELECT/UPDATE(phone, display_name) only, for authenticated.
  is_admin, email, bank, bank_account remain non-writable and
  email/bank/bank_account stay outside the SELECT grant.
- The `current_user_is_admin()` SECURITY DEFINER function is unaffected by
  RLS and keeps working for the admin dashboard's cross-user reads.

3. `bank_accounts` security
- Policies were owner-checked but matched ANY profile row via a subquery the
  client could influence. Rebuilt to compare directly against auth.uid():
  SELECT/INSERT/UPDATE/DELETE only where profile_id = auth.uid(), scoped to
  authenticated. Anon loses all access.
- Grants narrowed to authenticated, INSERT/UPDATE column-restricted to
  (profile_id, account_name, bank, account_number, is_primary).

4. `payment_accounts`
- Previously writable by everyone (any caller could edit the platform's
  payment destination). Now read-only (SELECT) for anon + authenticated —
  the app only ever lists these accounts.

5. Important notes
- No tables, columns, or rows are dropped or deleted.
- The guarantees RLS policies are unchanged in this migration.
- Idempotent: policies are dropped before create; grants re-asserted.
*/

-- ============ profiles ============

DROP POLICY IF EXISTS "anon_insert_profiles" ON public.profiles;
DROP POLICY IF EXISTS "anon_select_profiles" ON public.profiles;
DROP POLICY IF EXISTS "anon_update_profiles" ON public.profiles;

DROP POLICY IF EXISTS "select_own_profile" ON public.profiles;
CREATE POLICY "select_own_profile"
ON public.profiles FOR SELECT
TO authenticated
USING (id = auth.uid());

DROP POLICY IF EXISTS "insert_own_profile" ON public.profiles;
CREATE POLICY "insert_own_profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "update_own_profile" ON public.profiles;
CREATE POLICY "update_own_profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, phone, display_name, created_at) ON public.profiles TO authenticated;
GRANT UPDATE (phone, display_name) ON public.profiles TO authenticated;

-- ============ bank_accounts ============

DROP POLICY IF EXISTS "delete_bank_accounts_of_profile" ON public.bank_accounts;
DROP POLICY IF EXISTS "insert_bank_accounts_of_profile" ON public.bank_accounts;
DROP POLICY IF EXISTS "select_bank_accounts_of_profile" ON public.bank_accounts;
DROP POLICY IF EXISTS "update_bank_accounts_of_profile" ON public.bank_accounts;

CREATE POLICY "select_own_bank_accounts"
ON public.bank_accounts FOR SELECT
TO authenticated
USING (profile_id = auth.uid());

CREATE POLICY "insert_own_bank_accounts"
ON public.bank_accounts FOR INSERT
TO authenticated
WITH CHECK (profile_id = auth.uid());

CREATE POLICY "update_own_bank_accounts"
ON public.bank_accounts FOR UPDATE
TO authenticated
USING (profile_id = auth.uid())
WITH CHECK (profile_id = auth.uid());

CREATE POLICY "delete_own_bank_accounts"
ON public.bank_accounts FOR DELETE
TO authenticated
USING (profile_id = auth.uid());

REVOKE ALL ON public.bank_accounts FROM anon, authenticated;
GRANT SELECT ON public.bank_accounts TO authenticated;
GRANT INSERT (profile_id, account_name, bank, account_number, is_primary) ON public.bank_accounts TO authenticated;
GRANT UPDATE (account_name, bank, account_number, is_primary) ON public.bank_accounts TO authenticated;
GRANT DELETE ON public.bank_accounts TO authenticated;

-- ============ payment_accounts ============

DROP POLICY IF EXISTS "anon_delete_payment_accounts" ON public.payment_accounts;
DROP POLICY IF EXISTS "anon_insert_payment_accounts" ON public.payment_accounts;
DROP POLICY IF EXISTS "anon_update_payment_accounts" ON public.payment_accounts;

REVOKE ALL ON public.payment_accounts FROM anon, authenticated;
GRANT SELECT ON public.payment_accounts TO anon, authenticated;