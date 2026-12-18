# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase, oriented around deals/guarantees with user profiles, bank accounts, and payment accounts — a transactional/deals platform.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout throughout.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause, not generic placeholders; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Weak-password rejections surfaced with a specific Arabic message (min 8 chars, digits, upper/lowercase).
- Auth screens keep three modes: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up includes a live 4-segment password strength meter (Arabic labels: "ضعيفة جداً" / "ضعيفة" / "متوسطة" / "قوية", red/orange/green), shown only on sign-up.
- Phone field on sign-up is optional; copy no longer states it is mandatory.
- Post-payment buyer registration unified with normal signup flow.
- Routes (`/home`, deals, admin) and RTL Arabic UI kept intact.

## Decisions, constraints & rationale

- Supabase is the sole backend store (deals, profiles, bank/payment accounts, credentials). Connection in `src/lib/supabase.ts`; tables: guarantees, profiles, bank_accounts, payment_accounts + auth functions.
- Identity model: **email is the sole unique account identifier** (unique index enforced); phone nullable; sign-in no longer accepts phone. Password required (`signInWithPassword`).
- **Sign-in now authenticates by password first**: if the auth user exists but its profiles row is missing (accounts created while profile-save grants were broken), the row is auto-created from signup data (name/phone) and the user proceeds to `/home`. Fixes "لا يوجد حساب بهذا البريد أو الرقم" for legacy partial accounts.
- Verification flag: `ENABLE_AUTH_VERIFICATION = false` temporarily disables email-confirmation / 6-digit OTP blocking; users enter `/home` directly. Flip to `true` after deployment (custom domain + SMTP).
- `pending_approval` / admin-approval login blocker fully removed.
- Profiles table permissions fix (earlier session): signup failed with "تعذّر حفظ بيانات الحساب" because the **live Supabase project's** profiles table lacked anon read/write grants — earlier migrations had been applied to an old project. Fix applied to current project: restricted column grants (insert: email/phone/name; update: phone/name), matching policies for demo mode, and unique email index verified. Key lesson: verify schema/grants on the actual connected project, not assumed project.
- Client-side strength meter supplements server-side password policy; server rejections mapped to descriptive Arabic messages.
- Passwords never stored client-side. Supabase URL + anon key public-by-design; hardcoded fallbacks exist in client init after `.env` loading failed in preview. Env values never recorded in memory; `.env` optional.
- Error handling: no silent swallowing; log details to console, show Arabic message to user.
- UI fixes are minimal-touch: change only the exact target element, match shared styles first; typecheck and build are verification gates. Watch Arabic string quoting in DB migrations (a stray quote once broke one).

## Open questions & assumptions

- RLS still loose for production: profiles grants are demo-mode only; other tables (guarantees, payment_accounts) may still allow anonymous read/write — tightening proposed but not yet approved.
- Whether `.env` config is fully abandoned or fallbacks are only a safety net remains unresolved.
- Verification-disabled mode is for testing only; real deployment requires re-enabling email/OTP verification with proper SMTP and a custom domain.
- Auto-created profile rows for legacy accounts may lack some signup metadata; assumption is name/phone from the original signup are sufficient.
- Assumption: earlier blank preview was solely caused by missing Supabase config at startup.