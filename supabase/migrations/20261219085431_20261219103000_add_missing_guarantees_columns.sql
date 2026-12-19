/*
# Add missing guarantees columns skipped on the live project

1. Purpose
- Creating a guarantee fails because two early migrations were never applied
  to the currently connected project, so the table lacks columns the app
  writes on insert: `payment_status`, `duration_value`, `duration_unit`,
  `seller_phone`, and `buyer_phone`.

2. Modified Tables
- `guarantees`
  - ADD `payment_status` (text, NOT NULL, default 'unpaid') — unpaid / paid /
    verified / released / refunded, enforced by a named CHECK constraint.
  - ADD `duration_value` (numeric 12,2, nullable) — numeric duration the user
    typed.
  - ADD `duration_unit` (text, nullable, default 'days') — 'hours' or 'days'.
  - ADD `seller_phone` (text, nullable) — seller contact phone stored on the
    deal for role detection and sharing.
  - ADD `buyer_phone` (text, nullable) — buyer contact phone stored on the
    deal.

3. Security
- No RLS or grant changes. The table's existing permissive policies already
  cover all columns.

4. Important Notes
- All columns are added idempotently with safe defaults; no data is touched.
- Deliberately NOT replaying the two legacy phone-based auth migrations
  (`canonicalize_profiles_phone_unique`, `drop_legacy_passwordless_accounts`):
  under the current email-identity model they would wrongly merge or delete
  valid profiles. The columns above are the only schema this feature needs.
*/

ALTER TABLE public.guarantees
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS duration_value numeric(12, 2),
  ADD COLUMN IF NOT EXISTS duration_unit text DEFAULT 'days',
  ADD COLUMN IF NOT EXISTS seller_phone text,
  ADD COLUMN IF NOT EXISTS buyer_phone text;

ALTER TABLE public.guarantees DROP CONSTRAINT IF EXISTS guarantees_duration_unit_check;
ALTER TABLE public.guarantees ADD CONSTRAINT guarantees_duration_unit_check
  CHECK (duration_unit IN ('hours', 'days'));

ALTER TABLE public.guarantees DROP CONSTRAINT IF EXISTS guarantees_payment_status_check;
ALTER TABLE public.guarantees ADD CONSTRAINT guarantees_payment_status_check
  CHECK (payment_status IN ('unpaid', 'paid', 'verified', 'released', 'refunded'));