# Project memory

## Product intent & audience

- Vite + React app backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Auth is phone-number based (sign in / new account tabs by phone). Arabic-speaking audience; user-facing error messages are in Arabic.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors surfaced to users should be clear Arabic messages that include the real cause, not generic placeholders; full details (error code/message) go to console.
- Error messages in forms should be visually distinct and high-contrast: light red background, clear border, proper Arabic alignment/RTL, and screen-reader support. Same styling is used across multiple forms' error messages.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). Firebase and mock data are not used.
- DB connection lives in `src/lib/supabase.ts`; Supabase project `uixdgdchxckarvftplcc.supabase.co` is fully provisioned: 4 tables (guarantees, profiles, bank_accounts, payment_accounts) + 4 auth functions, tables currently empty (new app).
- Login session persisted client-side in localStorage; passwords never stored client-side, checked via server-side functions.
- Supabase URL + anon key are public-by-design; hardcoded fallbacks in client init after `.env` loading failed in preview. Env values themselves never recorded in memory. `.env` optional; app works without it.
- Error handling: previously several queries (bank accounts, payment accounts, deal lookup) swallowed errors silently; now failures are logged to console with details and shown to the user. Keep this pattern for future queries.
- UI fixes follow a minimal-touch pattern: locate the exact element, change only that element (e.g. one error message), verify no side effects; several error messages share the same styling, so match the right component first.
- Build and type check are the verification gates after fixes.

## Open questions & assumptions

- RLS is insecure for production: guarantees and payment_accounts policies currently allow anonymous read/write of all rows; acceptable for demo, tightening was proposed but not yet approved/done.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Which Supabase features are used beyond auth and basic reads/writes is not fully known (server-side auth functions exist; details unknown).
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.
- Confirmed: the "no account with this phone number" message is expected server behavior (no users yet), not a connection bug.