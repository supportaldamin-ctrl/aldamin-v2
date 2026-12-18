# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout throughout.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause, not generic placeholders; full details (code/message) to console only. Shared error styling across forms: light red background, clear border, RTL/Arabic alignment, screen-reader support.
- Weak-password rejections surfaced with a specific Arabic message explaining the cause and guidance (min 8 chars, digits, upper/lowercase) instead of a generic fallback.
- Auth flow has three separate modes: Sign In (email or phone + password), Sign Up (full name, email, phone, password + confirm, then in-screen 6-digit email OTP to activate), and Forgot Password (in-screen 6-digit email OTP → verify → set new password). OTP entry is embedded in UI screens; no email links.
- Password fields use an independent Eye/EyeOff visibility toggle per field (Password and Confirm Password toggle separately), shared component across sign-in, sign-up, and reset flows. Toggles are `type="button"`, keyboard accessible, with Arabic aria-labels.
- "Send verification code" button stays visible but disabled until required fields are filled; 6-digit OTP input appears only after sending, with inline "تحقق من الرمز" confirm button.
- Sign In form includes a "تذكرني" checkbox below the password field, checked by default; other flows keep persistent sessions automatically.
- Sign-up screen includes a live password strength meter: 4-segment bar below the password field with Arabic labels ("ضعيفة جداً" / "ضعيفة" / "متوسطة" / "قوية") colored red/orange/green, plus a short hint about achieving max strength (8+ chars, digits, upper/lowercase, symbols). Shown only on sign-up, not sign-in or reset.
- Post-payment buyer registration unified with the normal signup flow.
- Routes (`/home`, deals, admin) and RTL Arabic UI kept intact.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). No Firebase or mock data.
- DB connection in `src/lib/supabase.ts`; project provisioned with 4 tables (guarantees, profiles, bank_accounts, payment_accounts) + 4 auth functions.
- Auth: email/password + email OTP via `supabase.auth.verifyOtp({ email, token, type })`. OTP type mapping: **"signup"** for new-account activation (with automatic fallback to **"email"** if "signup" fails), **"recovery"** for password reset, "email" as generic/alternative type. No `pending_approval` guard exists in the codebase.
- Client-side strength meter supplements (does not replace) the DB's server-side password-strength policy; server rejection reasons still mapped to descriptive Arabic messages.
- Sessions: login session persisted client-side; "remember me" controls whether the session survives browser close. Passwords never stored client-side.
- Supabase URL + anon key are public-by-design; hardcoded fallbacks in client init after `.env` loading failed in preview. Env values never recorded in memory; `.env` optional.
- Error handling: no silent swallowing; log details to console and show user-facing Arabic message.
- UI fixes are minimal-touch: change only the exact target element, match shared styles first; typecheck and build are verification gates.

## Open questions & assumptions

- RLS is insecure for production: guarantees and payment_accounts allow anonymous read/write; acceptable for demo, tightening proposed but not yet approved.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Server-side auth functions refactored for password + OTP; internals partially unknown — the "signup"→"email" fallback may mask which OTP type the server actually sends.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.