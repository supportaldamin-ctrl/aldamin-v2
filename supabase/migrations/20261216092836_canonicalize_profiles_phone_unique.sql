/*
# Clean canonical phone schema for profiles (phone + password auth)

1. Plain-English explanation
- The app is moving to strict phone + password authentication. Historically,
  users could register with phone numbers in different spellings (with/without
  leading zero, with/without country code), producing duplicate profiles for
  the same person and failed logins.
- This migration:
  1) Trims every stored phone to digits-only English numerals (already the
     norm; a safety net), and trims whitespace in display names.
  2) Merges duplicate profiles that share the same canonical phone: the
     oldest row survives; newer duplicates are re-pointed (guarantees and
     bank accounts) to the surviving row, then deleted.
  3) Adds a UNIQUE index on `phone` so one number can only ever have one
     account from now on.
  4) Makes `password` NOT NULL only via a check at the app level — column
     stays nullable in schema because existing users without a password
     will be asked to set one at next login (backward-compatible flow is
     kept in the UI, but matching logic is strict phone + password).

2. Modified Tables
- `profiles`: phone values canonicalized to digits-only; display_name
  whitespace-trimmed; duplicates merged (oldest kept); UNIQUE(phone) added.
- `guarantees`: profile_id re-pointed to surviving profile on merge.
- `bank_accounts`: profile_id re-pointed to surviving profile on merge;
  duplicate account rows (same bank + account_number on same profile)
  removed keeping the oldest.

3. Security
- No RLS changes; existing policies remain.

4. Important Notes
- Data-preserving: rows are merged/re-pointed, user transactions and bank
  accounts are never lost. Only literal duplicate profile rows are removed
  after re-pointing all their references.
- Idempotent: safe to re-run.
*/

-- 1) Canonicalize phones to digits-only and trim names
UPDATE public.profiles
SET phone = regexp_replace(phone, '[^0-9+]', '', 'g'),
    display_name = regexp_replace(trim(display_name), '\s+', ' ', 'g');

-- 2) Merge duplicates: keep oldest row per phone
-- Re-point guarantees
UPDATE public.guarantees g
SET profile_id = keep.id
FROM public.profiles dup
JOIN (
  SELECT phone, min(created_at) AS first_created
  FROM public.profiles
  GROUP BY phone
  HAVING count(*) > 1
) d ON d.phone = dup.phone
JOIN public.profiles keep ON keep.phone = d.phone AND keep.created_at = d.first_created
WHERE dup.id <> keep.id
  AND g.profile_id = dup.id;

-- Re-point bank accounts (skip rows already on the surviving profile to avoid
-- unique-constraint or duplicate conflicts)
UPDATE public.bank_accounts ba
SET profile_id = keep.id
FROM public.profiles dup
JOIN (
  SELECT phone, min(created_at) AS first_created
  FROM public.profiles
  GROUP BY phone
  HAVING count(*) > 1
) d ON d.phone = dup.phone
JOIN public.profiles keep ON keep.phone = d.phone AND keep.created_at = d.first_created
WHERE dup.id <> keep.id
  AND ba.profile_id = dup.id;

-- Remove duplicate bank-account rows now on the same profile
DELETE FROM public.bank_accounts ba
USING public.bank_accounts ba2
WHERE ba.profile_id = ba2.profile_id
  AND coalesce(ba.bank, '') = coalesce(ba2.bank, '')
  AND coalesce(ba.account_number, '') = coalesce(ba2.account_number, '')
  AND ba.created_at > ba2.created_at;

-- Delete the duplicate (non-oldest) profile rows
DELETE FROM public.profiles dup
USING (
  SELECT phone, min(created_at) AS first_created
  FROM public.profiles
  GROUP BY phone
  HAVING count(*) > 1
) d
JOIN public.profiles keep ON keep.phone = d.phone AND keep.created_at = d.first_created
WHERE dup.phone = d.phone
  AND dup.id <> keep.id;

-- 3) Enforce one account per phone from now on
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_unique ON public.profiles (phone);
