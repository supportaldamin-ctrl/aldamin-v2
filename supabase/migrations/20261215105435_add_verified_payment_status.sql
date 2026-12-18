/*
# Add 'verified' payment status (escrow held after admin verification)

1. Plain-English explanation
- Payment flow now has an explicit verification stage: when the buyer submits
  receipt digits, status becomes 'paid' (awaiting verification). When the admin
  verifies, it becomes 'verified' (funds safely held in escrow).

2. Modified tables
- `guarantees`: payment_status CHECK constraint now allows 'verified'.

3. Security
- No RLS or grant changes.
*/

ALTER TABLE guarantees DROP CONSTRAINT IF EXISTS guarantees_payment_status_check;
ALTER TABLE guarantees ADD CONSTRAINT guarantees_payment_status_check
  CHECK (payment_status IN ('unpaid', 'paid', 'verified', 'released', 'refunded'));