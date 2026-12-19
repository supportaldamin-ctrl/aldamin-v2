/*
# Add missing paid_at timestamp column to guarantees

1. Purpose
- Payment confirmation failed with "Could not find the 'paid_at' column"
  (PGRST204). The original migration that introduced `paid_at` was never
  applied to the live project; the column exists in code but not in the
  table.

2. Modified Tables
- `guarantees`
  - ADD `paid_at` (timestamptz, nullable) — the moment the buyer confirmed
    payment. Remains NULL for unpaid deals.

3. Security
- No RLS, policy, or grant changes.

4. Important Notes
- Idempotent (`ADD COLUMN IF NOT EXISTS`); no data is touched.
*/

ALTER TABLE public.guarantees ADD COLUMN IF NOT EXISTS paid_at timestamptz;