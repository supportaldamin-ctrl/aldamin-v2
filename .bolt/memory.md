# Project memory

## Product intent & audience

- Vite + React app backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — suggests a marketplace or transactional/deals platform.
- Auth is phone-number based (sign in / new account tabs by phone).

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- No design system or styling direction inferred yet.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). Firebase and mock data are not used.
- Login session is persisted client-side in localStorage (profile saved after sign-in so user stays logged in across refreshes); passwords are never stored client-side and are checked via server-side functions.
- Supabase client config: URL + anon public key are public-by-design values; they're hardcoded as fallbacks in the client init after `.env` loading failed in preview. Env values themselves must never be recorded in memory — only their presence and purpose.
- `.env` is optional; missing file does not break the app because of the built-in fallback.
- Build and type check are the verification gates used after fixes.

## Open questions & assumptions

- Unresolved: whether `.env` config is fully abandoned or fallbacks remain only a safety net; no confirmation of RLS policy setup/verification (security relies on row-level security, not key secrecy).
- Not yet confirmed which Supabase features are used beyond auth and basic reads/writes; server-side auth functions exist but details unknown.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.
- User-facing "no account with this phone number" error is expected behavior, not a config bug.