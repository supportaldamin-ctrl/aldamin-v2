/*
# Make duration optional on guarantees (apply missed migration)

1. Purpose
- Guarantee creation still fails with "null value in column duration_days
  violates not-null constraint" when the user leaves the duration field
  empty. The legacy migration that made duration optional was never applied
  to the live project.

2. Modified Tables
- `guarantees`
  - `expires_at` becomes nullable (a deal without a duration never expires).
  - `duration_days` becomes nullable (the legacy whole-days column is filled
    only when the user chose a duration in days).
  - The `guarantees_duration_days_check` constraint is dropped because it
    rejects NULL semantics under NOT NULL; `duration_value` + `duration_unit`
    remain the canonical fields.

3. Security
- No RLS, policy, or grant changes.

4. Important Notes
- Idempotent; no data is modified — only constraints are relaxed.
*/

ALTER TABLE public.guarantees ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE public.guarantees ALTER COLUMN duration_days DROP NOT NULL;
ALTER TABLE public.guarantees DROP CONSTRAINT IF EXISTS guarantees_duration_days_check;