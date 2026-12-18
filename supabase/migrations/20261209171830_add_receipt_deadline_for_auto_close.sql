/*
# Add 24-hour receipt confirmation window

1. Modified Tables
- `guarantees`
  - `receipt_deadline` (timestamptz, nullable) — set when the seller confirms
    delivery. If the buyer does not confirm receipt or open a dispute before
    this deadline, the transaction closes automatically in the seller's favor.
  - `auto_closed_at` (timestamptz, nullable) — records when the auto-close ran.

2. Security
- No changes: RLS policies and grants on `guarantees` are unchanged; both new
  columns are covered by the existing table-level grants.
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS receipt_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS auto_closed_at timestamptz;
