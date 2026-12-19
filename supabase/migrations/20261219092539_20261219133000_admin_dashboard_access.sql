/*
# Prepare secure access for the Admin Dashboard

1. Existing Tables
- `profiles` remains unchanged as the account and authorization table.
- `guarantees` remains unchanged as the deals table.
- `bank_accounts` and `payment_accounts` remain unchanged.

2. Data Integrity
- Ensures the profile whose email matches `hashcaash@gmail.com` case-insensitively has `is_admin = true`.
- No passwords, authentication records, or user data are created, deleted, or replaced.

3. Security Changes
- Grants authenticated and anonymous application roles SELECT access only to the profile fields needed by existing account flows and the dashboard: id, email, phone, display_name, bank, bank_account, and created_at.
- Deliberately does not grant SELECT access to `profiles.is_admin`; authorization remains encapsulated by `current_user_is_admin()`.
- Keeps the existing guarantees policies, which use the security-definer admin check to allow administrators to read and update deals while preserving the existing guest and party flows.

4. Important Notes
- The browser never receives the admin flag through a direct column query.
- Supabase Auth remains the only password and sign-in authority.
*/

GRANT SELECT (id, email, phone, display_name, bank, bank_account, created_at)
ON public.profiles TO anon, authenticated;

UPDATE public.profiles
SET is_admin = true
WHERE lower(email) = 'hashcaash@gmail.com';
