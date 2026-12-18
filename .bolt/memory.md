# Project memory

## Product intent & audience

- Vite + React app using Supabase as backend/database; audience not yet inferred from current context.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- No design system or styling direction inferred yet.

## Decisions, constraints & rationale

- Supabase client requires env variables (URL + anon public key) supplied via a `.env` file loaded by Vite; app intentionally crashes at startup rather than rendering without them.
- Environment values must never be stored in this memory file — only their presence and purpose are recorded.

## Open questions & assumptions

- Assumption: preview refresh alone resolves startup crashes once env/config is fixed; a manual reload may be needed.
- Not yet confirmed which Supabase features the app uses (auth, data reads/writes) or whether auth flows exist.