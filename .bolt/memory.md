# Project memory

## Product intent & audience

- Vite + React app backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Arabic-speaking audience; all UI and user-facing messages in Arabic.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause, not generic placeholders; full details (code/message) to console only. Shared error styling across forms: light red background, clear border, proper RTL/Arabic alignment, screen-reader support.
- Weak-password rejections from the DB are now surfaced to users with a specific Arabic message explaining the cause (password too weak/guessable) and guidance (min 8 chars, digits, upper/lowercase), instead of the generic "تعذّر إنشاء الحساب" fallback.
- Auth flow (replaced the old unified OTP-only screen) has three separate modes: Sign In (email or phone + password, never display name alone), Sign Up (full name, email, phone for contact — no "واتساب" text in fields — password + confirm, then one-time Email OTP to activate), and Forgot Password (Email OTP → verify → set new password).
- Password fields use an independent Eye/EyeOff visibility toggle per field (Password and Confirm Password toggle separately, never linked), implemented as a shared input component used across sign-in, sign-up, and reset flows. Toggle buttons are `type="button"`, keyboard accessible, with Arabic aria-labels ("إظهار كلمة المرور" / "إخفاء كلمة المرور").
- "Send verification code" button stays visible but disabled until required fields are filled; OTP input appears only after sending.
- Sign In form includes a "تذكرني" checkbox below the password field, checked by default; other flows (signup, reset, admin) keep persistent sessions automatically.
- Post-payment buyer registration unified with the normal signup flow.
- Routes (`/home`, deals, admin) and RTL Arabic UI kept intact.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). No Firebase or mock data.
- DB connection in `src/lib/supabase.ts`; project provisioned with 4 tables (guarantees, profiles, bank_accounts, payment_accounts) + 4 auth functions.
- Auth: standard email/password + email OTP (activation and reset); phone lookup at sign-in supported via a DB read policy. Admin page uses the unified auth session, not a legacy session.
- Sign-up passwords are additionally validated against the DB's password-strength policy; rejection reasons are mapped to descriptive Arabic error messages rather than being swallowed.
- Sessions: login session persisted client-side; "remember me" choice controls whether the session survives browser close. Passwords never stored client-side.
- Supabase URL + anon key are public-by-design; hardcoded fallbacks in client init after `.env` loading failed in preview. Env values never recorded in memory; `.env` optional.
- Error handling: no silent swallowing; log to console with details and show user.
- UI fixes are minimal-touch: change only the exact target element, match shared styles to the right component first; typecheck and build are verification gates.

## Open questions & assumptions

- RLS is insecure for production: guarantees and payment_accounts allow anonymous read/write; acceptable for demo, tightening proposed but not yet approved.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Server-side auth functions refactored for password + OTP; internals partially unknown.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.