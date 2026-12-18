# Project memory

## Product intent & audience

- Vite + React app backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Arabic-speaking audience; all UI and user-facing messages in Arabic.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause, not generic placeholders; full details (code/message) to console only.
- Error styling: light red background, clear border, proper RTL/Arabic alignment, screen-reader support; shared across forms' error messages.
- Auth flow (replaced the old unified OTP-only screen) has three separate modes: Sign In (email or phone + password, never display name alone), Sign Up (full name, email, phone for contact — no "واتساب" text in fields — password + confirm, then one-time Email OTP to activate), and Forgot Password (Email OTP → verify → set new password).
- "Send verification code" button stays visible but disabled until required fields are filled; OTP input appears only after sending.
- Post-payment buyer registration was unified with the normal signup flow (password + confirm + OTP before completing payment).
- Routes (`/home`, deals, admin) and RTL Arabic UI kept intact.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). No Firebase or mock data.
- DB connection in `src/lib/supabase.ts`; project `uixdgdchxckarvftplcc.supabase.co` provisioned: 4 tables (guarantees, profiles, bank_accounts, payment_accounts) + 4 auth functions.
- Auth switched from phone-OTP-only to standard email/password + email OTP (activation and reset); phone lookup at sign-in is supported via a DB read policy added for that purpose. Admin page now uses the unified auth session instead of a separate legacy session.
- Login session persisted client-side; passwords never stored client-side.
- Supabase URL + anon key are public-by-design; hardcoded fallbacks in client init after `.env` loading failed in preview. Env values never recorded in memory; `.env` optional.
- Error handling: no silent swallowing; log to console with details and show user. Keep for future queries.
- UI fixes are minimal-touch: change only the exact target element, match shared styles to the right component first; typecheck and build are verification gates. A syntax slip during auth-function refactor (dropped input definition) was caught by typecheck — keep careful with large block replacements.

## Open questions & assumptions

- RLS is insecure for production: guarantees and payment_accounts allow anonymous read/write; acceptable for demo, tightening proposed but not yet approved.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Server-side auth functions were refactored for password + OTP; full details of their internals remain partially unknown.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.
- Confirmed: "no account with this phone number" was expected server behavior (no users yet), not a connection bug.