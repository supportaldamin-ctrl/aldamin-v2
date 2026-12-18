/*
# Drop legacy passwordless accounts and enforce strict phone+password schema

1. Plain-English explanation
- The app now requires every account to have been created with a phone number
  and a password. Old accounts created with "name + phone only" (no password)
  cannot authenticate under the new strict model, so they are removed:
  - Deals (guarantees) keep ALL their data. Only the account-owner link on a
    deal is detached (set to NULL); the buyer/seller names and phone numbers
    stored on each deal remain, so deals stay viewable and searchable.
  - Saved bank accounts that belonged to removed accounts are removed with
    them (they were only usable by that account).
- The one account that already has a password (صالح علي, 012332157) is kept.

2. Modified Tables
- `guarantees`: profile_id set to NULL for deals owned by removed accounts.
  No deal content is changed.
- `bank_accounts`: rows belonging to removed accounts deleted.
- `profiles`: all rows without a password deleted; `password` becomes NOT NULL
  with a minimum length of 4; `phone` gets a digits-only (English 0-9)
  format check.

3. Security
- No RLS changes; existing policies remain. Constraints enforce clean data
  for the strict phone+password flow.

4. Important Notes
- Data-preserving for deals: only account rows are removed, never deal rows.
- Idempotent: safe to re-run (deletes only rows still without a password).
*/

-- Detach deals from accounts that are being removed (keeps every deal row)
UPDATE public.guarantees
SET profile_id = NULL
WHERE profile_id IN (SELECT id FROM public.profiles WHERE password IS NULL);

-- Remove saved bank accounts belonging to removed accounts
DELETE FROM public.bank_accounts
WHERE profile_id IN (SELECT id FROM public.profiles WHERE password IS NULL);

-- Remove legacy passwordless accounts
DELETE FROM public.profiles
WHERE password IS NULL;

-- Strict schema: password required, phone digits-only
ALTER TABLE public.profiles ALTER COLUMN password SET NOT NULL;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_password_min;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_password_min CHECK (char_length(password) >= 4);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_phone_digits;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_phone_digits CHECK (phone ~ '^[0-9]{9,15}$');
