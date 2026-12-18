/*
# Make duration optional + support hours unit

## 1. Modified Tables
- `guarantees`
  - ADD `duration_unit` (text, nullable, default 'days') — وحدة المدة: hours / days (اختياري)
  - `duration_days` remains the canonical value in DAYS but is now nullable (duration optional).
    We keep the column name for compatibility; when unit is hours we store the day-equivalent
    (e.g. 6 hours -> 0.25) but also keep duration_unit to display correctly. Actually simpler:
    store duration_value (numeric) + duration_unit, and compute expires_at accordingly.
  - ADD `duration_value` (numeric, nullable) — قيمة المدة (اختياري)
  - `expires_at` becomes nullable (optional duration => no expiry).

## Notes
- duration_days kept for backward compat but new inserts use duration_value + duration_unit.
- Existing rows: duration_days populated, duration_value/duration_unit backfilled.
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS duration_unit text DEFAULT 'days' CHECK (duration_unit IN ('hours', 'days')),
  ADD COLUMN IF NOT EXISTS duration_value numeric(12, 2);

-- Backfill duration_value from duration_days for existing rows
UPDATE guarantees
SET duration_value = duration_days::numeric, duration_unit = 'days'
WHERE duration_value IS NULL AND duration_days IS NOT NULL;

-- Make expires_at nullable (optional duration)
ALTER TABLE guarantees ALTER COLUMN expires_at DROP NOT NULL;

-- Make duration_days nullable
ALTER TABLE guarantees ALTER COLUMN duration_days DROP NOT NULL;
