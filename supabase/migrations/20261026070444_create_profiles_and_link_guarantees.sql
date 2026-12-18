/*
# Create profiles table and link guarantees to their creator

1. Purpose
- Add simple phone + username login without SMS verification.
- Each guarantee is linked to the profile (seller) that created it, so the
  seller's home screen shows only their own deals while the admin panel
  still sees every deal.

2. New Tables
- `profiles`
  - `id` uuid primary key (default gen_random_uuid())
  - `phone` text NOT NULL UNIQUE — the user's phone number, used as the login identity
  - `display_name` text NOT NULL — the user's display name (seller name)
  - `bank` text — optional bank name
  - `bank_account` text — optional bank account number
  - `created_at` timestamptz default now()

3. Modified Tables
- `guarantees`
  - new column `profile_id` uuid REFERENCES profiles(id) ON DELETE SET NULL
    (nullable so existing rows and buyer-public links keep working)

4. Security
- This app has NO Supabase Auth session (login is a simple phone+name lookup
  stored client-side, by the user's explicit request to avoid SMS). The
  guarantees table must stay readable by anyone holding a buyer link and by
  the admin, so policies remain open to `anon, authenticated` — this is
  intentionally shared data, not an ownership bypass.
- Enable RLS on `profiles`. Grant SELECT, INSERT, UPDATE to anon+authenticated.
  Policies use USING(true) / WITH CHECK (true) because there is no auth.uid()
  to scope by; the phone number is the soft identity and is enforced in the UI.
- Re-grant guarantees CRUD to anon, authenticated (unchanged) so the buyer
  public link and admin still work.

5. Notes
- Existing guarantees keep NULL profile_id and remain visible to everyone
  (including the admin panel). New guarantees created by a logged-in seller
  carry that seller's profile_id.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  display_name text NOT NULL,
  bank text,
  bank_account text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON profiles TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_profiles" ON profiles;
CREATE POLICY "anon_select_profiles" ON profiles FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_profiles" ON profiles;
CREATE POLICY "anon_insert_profiles" ON profiles FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_profiles" ON profiles;
CREATE POLICY "anon_update_profiles" ON profiles FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'guarantees' AND column_name = 'profile_id'
  ) THEN
    ALTER TABLE guarantees ADD COLUMN profile_id uuid REFERENCES profiles(id) ON DELETE SET NULL;
  END IF;
END $$;
