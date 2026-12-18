/*
# Allow authenticated profile lookup for password sign-in

1. Purpose
- The standard sign-in form accepts either email or phone.
- After Supabase verifies the password, the app must load the matching profile
  so existing deals continue to use the stored phone number.

2. Modified Tables
- `profiles`
  - allow safe SELECT access to `email` in addition to the existing safe profile
    columns.
  - the legacy password column remains unreadable and is not returned.

3. Security
- No password, hash, or credential column is granted to the client.
- Existing RLS policies remain unchanged.

4. Important Notes
- No profile, deal, phone, or bank data is deleted.
- This change supports both email and phone lookup after password authentication.
*/

GRANT SELECT (id, email, phone, display_name, bank, bank_account, created_at)
ON public.profiles TO anon, authenticated;
