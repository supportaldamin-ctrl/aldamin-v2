/*
# Create guarantees table (single-tenant, no auth)

تطبيق ضمان بسيط لعمليات البيع والشراء عبر الإنترنت.

## 1. New Tables
- `guarantees`
  - `id` (uuid, primary key)
  - `seller_name` (text, not null) — اسم البائع
  - `buyer_name` (text, not null) — اسم المشتري
  - `amount` (numeric, not null) — مبلغ الضمان
  - `duration_days` (integer, not null) — المدة المتفق عليها بالأيام
  - `status` (text, not null default 'active') — حالة الضمان: active / completed / disputed
  - `notes` (text, nullable) — ملاحظات اختيارية
  - `created_at` (timestamptz, default now())
  - `expires_at` (timestamptz, not null) — تاريخ انتهاء الضمان

## 2. Security
- Enable RLS on `guarantees`.
- Grant CRUD to `anon` + `authenticated` so the Data API can reach the table.
- Allow anon + authenticated CRUD because the data is intentionally shared/public (no sign-in app).
*/

CREATE TABLE IF NOT EXISTS guarantees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_name text NOT NULL,
  buyer_name text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  duration_days integer NOT NULL CHECK (duration_days > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'disputed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

ALTER TABLE guarantees ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON guarantees TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_guarantees" ON guarantees;
CREATE POLICY "anon_select_guarantees" ON guarantees FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_guarantees" ON guarantees;
CREATE POLICY "anon_insert_guarantees" ON guarantees FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_guarantees" ON guarantees;
CREATE POLICY "anon_update_guarantees" ON guarantees FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_guarantees" ON guarantees;
CREATE POLICY "anon_delete_guarantees" ON guarantees FOR DELETE
  TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS guarantees_status_idx ON guarantees(status);
CREATE INDEX IF NOT EXISTS guarantees_created_at_idx ON guarantees(created_at DESC);
