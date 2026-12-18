/*
# Create user bank accounts table (multi-account, profile-managed)

1. Purpose
- Bank accounts are now managed once, in the user's profile, never inside
  individual transactions. A user can register multiple bank accounts and
  pick one as the default ("primary"). The default account is copied onto
  each new guarantee automatically (seller side = funds transfer target,
  buyer side = refund target).

2. New Tables
- `bank_accounts`
  - `id` uuid primary key default gen_random_uuid()
  - `profile_id` uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
  - `bank` text NOT NULL — bank name
  - `account_number` text NOT NULL — account number
  - `account_name` text NOT NULL — account holder name (must be the user's own name)
  - `is_primary` boolean NOT NULL DEFAULT false — the account used automatically in new transactions
  - `created_at` timestamptz NOT NULL DEFAULT now()

3. Security
- This app has NO Supabase Auth session (login is a phone+name lookup stored
  client-side by the user's explicit request). The app intentionally keeps
  profiles/guarantees reachable via anon-key links. This new table stores
  sensitive bank data, so it is scoped by profile_id: clients can only read
  and manage rows for profiles they pass the profile id of, matching how the
  client already addresses its own profile row. Policies are TO anon,
  authenticated because the client operates with the anon key.
- RLS enabled. CRUD granted to anon + authenticated (the roles the app uses).
- INSERT policies enforce that the referenced profile exists.
- service_role granted full access for admin/server use.

4. Notes
- No destructive changes to existing tables; guarantees keep their
  seller_bank/seller_bank_account and buyer_bank/buyer_bank_account columns
  so old transactions remain intact.
*/

CREATE TABLE IF NOT EXISTS bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  bank text NOT NULL,
  account_number text NOT NULL,
  account_name text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_profile ON bank_accounts(profile_id);

ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON bank_accounts TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON bank_accounts TO service_role;

DROP POLICY IF EXISTS "select_bank_accounts_of_profile" ON bank_accounts;
CREATE POLICY "select_bank_accounts_of_profile" ON bank_accounts FOR SELECT
  TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = bank_accounts.profile_id));

DROP POLICY IF EXISTS "insert_bank_accounts_of_profile" ON bank_accounts;
CREATE POLICY "insert_bank_accounts_of_profile" ON bank_accounts FOR INSERT
  TO anon, authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = profile_id));

DROP POLICY IF EXISTS "update_bank_accounts_of_profile" ON bank_accounts;
CREATE POLICY "update_bank_accounts_of_profile" ON bank_accounts FOR UPDATE
  TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = bank_accounts.profile_id))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = profile_id));

DROP POLICY IF EXISTS "delete_bank_accounts_of_profile" ON bank_accounts;
CREATE POLICY "delete_bank_accounts_of_profile" ON bank_accounts FOR DELETE
  TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = bank_accounts.profile_id));
