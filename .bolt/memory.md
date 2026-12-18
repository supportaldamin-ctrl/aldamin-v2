# Project memory

## Product intent & audience

- Vite + React app backed by Supabase; audience and product purpose not yet inferred.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- No design system or styling direction inferred yet.

## Decisions, constraints & rationale

- Supabase client requires URL + anon public key; originally expected via `.env` loaded by Vite, with intentional crash at startup if missing.
- Preview server repeatedly failed to pick up env config, so connection values are now hardcoded as fallbacks directly in the client init code. Rationale: URL and anon key are public by design (ship in browser bundle); actual data protection relies on Supabase's row-level security policies, not key secrecy.
- Env values themselves must never be recorded in this memory — only their presence and purpose.
- Build and type check are the verification gates used after fixes.

## Open questions & assumptions

- Unresolved: whether `.env` config is fully abandoned or fallbacks remain only a safety net; no mention of RLS policy setup/verification.
- Assumption: blank preview was solely caused by missing Supabase config at startup.
- Not yet confirmed which Supabase features are used (auth, reads/writes) or whether auth flows exist.