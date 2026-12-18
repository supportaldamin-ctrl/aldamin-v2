# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout throughout.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause, not generic placeholders; full details (code/message) to console only. Shared error styling across forms: light red background, clear border, RTL/Arabic alignment, screen-reader support.
- Weak-password rejections surfaced with a specific Arabic message explaining the cause and guidance (min 8 chars, digits, upper/lowercase) instead of a generic fallback.
- Auth screens keep three modes: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up includes a live 4-segment password strength meter (Arabic labels: "ضعيفة جداً" / "ضعيفة" / "متوسطة" / "قوية", red/orange/green) shown only on sign-up.
- Phone field on sign-up is now optional; its helper/validation copy no longer states it is mandatory.
- Post-payment buyer registration unified with the normal signup flow.
- Routes (`/home`, deals, admin) and RTL Arabic UI kept intact.

## Decisions, constraints & rationale

- Data storage: Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). No Firebase or mock data.
- DB connection in `src/lib/supabase.ts`; tables: guarantees, profiles, bank_accounts, payment_accounts + auth functions.
- Identity model: **email is the sole unique account identifier**; DB migration applied to make phone nullable/optional (sign-in no longer accepts phone login). Password stays required (`signInWithPassword`).
- Verification flag: `ENABLE_AUTH_VERIFICATION = false` temporarily disables blocking on email confirmation / 6-digit OTP during registration and login; users enter `/home` directly. Flip to `true` after deployment (custom domain + SMTP) to re-enable verification.
- `pending_approval` / admin-approval login blocker fully removed; earlier OTP type mapping ("signup" with fallback to "email", "recovery" for reset) remains relevant only when the flag is re-enabled.
- Client-side strength meter supplements (does not replace) server-side password policy; server rejections mapped to descriptive Arabic messages.
- Passwords never stored client-side. Supabase URL + anon key are public-by-design; hardcoded fallbacks exist in client init after `.env` loading failed in preview. Env values never recorded in memory; `.env` optional.
- Error handling: no silent swallowing; log details to console and show user-facing Arabic message.
- UI fixes are minimal-touch: change only the exact target element, match shared styles first; typecheck and build are verification gates. A stray quote inside an Arabic message once broke a DB migration — watch Arabic string quoting in migrations.

## Open questions & assumptions

- RLS is insecure for production: guarantees and payment_accounts allow anonymous read/write; acceptable for demo, tightening proposed but not yet approved.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Verification-disabled mode is for testing only; real deployment requires re-enabling email/OTP verification with proper SMTP and a custom domain.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.