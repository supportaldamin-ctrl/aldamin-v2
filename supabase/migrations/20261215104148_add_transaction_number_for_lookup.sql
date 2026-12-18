/*
# Add unique transaction number (tx_number) to guarantees

1. Plain-English explanation
- Every transaction gets a short, unique, human-readable number (6 English digits, e.g. 104230)
  that is displayed on the transaction details screen and in share messages.
- Users can type this number into a lookup field to open the transaction directly,
  even if their phone number was entered incorrectly at creation time.

2. Modified tables
- `guarantees`: new nullable text column `tx_number` (unique). Nullable so legacy
  inserts without a number never fail; the app always generates one for new rows.

3. Backfill
- Existing rows receive sequential numbers 100001, 100002, ... in creation order,
  guaranteeing uniqueness without collisions.

4. Security
- No RLS or grant changes: same table, same policies. The unique index only
  enforces uniqueness and does not alter access.
*/

ALTER TABLE guarantees ADD COLUMN IF NOT EXISTS tx_number text;

WITH numbered AS (
  SELECT id, 100000 + row_number() OVER (ORDER BY created_at) AS n
  FROM guarantees
  WHERE tx_number IS NULL
)
UPDATE guarantees
SET tx_number = lpad(numbered.n::text, 6, '0')
FROM numbered
WHERE guarantees.id = numbered.id;

CREATE UNIQUE INDEX IF NOT EXISTS guarantees_tx_number_key ON guarantees (tx_number);