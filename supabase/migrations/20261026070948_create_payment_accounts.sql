/*
# Create payment_accounts table for the app's deposit accounts

1. Purpose
- The buyer deposits the guarantee amount into one of the app's bank accounts.
- Previously this was a hardcoded string. Now it lives in the database so the
  admin can add/edit additional bank accounts in the future without touching code.

2. New Tables
- `payment_accounts`
  - `id` uuid primary key (default gen_random_uuid())
  - `label` text NOT NULL — short label, e.g. "بنك الخرطوم"
  - `account_name` text NOT NULL — account holder name
  - `account_number` text NOT NULL — account number
  - `bank` text NOT NULL — bank name
  - `is_primary` boolean NOT NULL default false — marks the default account shown first
  - `created_at` timestamptz default now()

3. Seed
- Insert the owner's account: بنك الخرطوم، هاشم جمال الدين محمد، رقم 2136435, primary.

4. Security
- This app has no Supabase Auth session (login is phone+name only). The buyer
  page (anon) must read these accounts, and the admin (password-protected,
  client-side) writes them. So policies are open to anon, authenticated — same
  pattern as guarantees and profiles. This is intentionally shared data.
- Enable RLS. Grant SELECT, INSERT, UPDATE, DELETE to anon, authenticated.
*/

CREATE TABLE IF NOT EXISTS payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  account_name text NOT NULL,
  account_number text NOT NULL,
  bank text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE payment_accounts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON payment_accounts TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_payment_accounts" ON payment_accounts;
CREATE POLICY "anon_select_payment_accounts" ON payment_accounts FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_payment_accounts" ON payment_accounts;
CREATE POLICY "anon_insert_payment_accounts" ON payment_accounts FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_payment_accounts" ON payment_accounts;
CREATE POLICY "anon_update_payment_accounts" ON payment_accounts FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_payment_accounts" ON payment_accounts;
CREATE POLICY "anon_delete_payment_accounts" ON payment_accounts FOR DELETE
  TO anon, authenticated USING (true);

INSERT INTO payment_accounts (label, account_name, account_number, bank, is_primary)
SELECT 'بنك الخرطوم', 'هاشم جمال الدين محمد', '2136435', 'بنك الخرطوم', true
WHERE NOT EXISTS (SELECT 1 FROM payment_accounts WHERE account_number = '2136435');
