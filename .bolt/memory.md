# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase — a deals/guarantees platform with user profiles, bank accounts, and payment accounts.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout. Key routes: `/home`, `/admin`, deals pages.
- Post-payment buyer registration unified with the normal signup flow.
- Admin Dashboard at `/admin` exists for platform administration; access is by DB flag, not role UI.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Auth screens: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up has a live 4-segment password strength meter (Arabic labels, red/orange/green), only on sign-up. Phone field optional.
- Buyer flow: logged-in users who pick the buyer role and complete the form go straight to payment confirmation ("تم تأكيد الدفع بنجاح" with confirmation time + receipt number) — signup modal only for guests.
- Share button on deals shows counterparty per role: seller "شارك مع المشتري", buyer "شارك مع البائع".
- Guarantee creation succeeds from either role, appears on `/home` immediately; duration optional.
- Admin route shows an Arabic "هذه الصفحة مخصصة للمدير فقط" access-denied view instead of the dashboard for non-admins/non-logged-in users.

## Decisions, constraints & rationale

- Supabase is the sole backend; connection in `src/lib/supabase.ts`, UI in `src/App.tsx`. Tables: `profiles`, `guarantees` (deals), `bank_accounts`, `payment_accounts`.
- **Email is the sole unique account identifier** (unique index on `lower(email)`); `phone` nullable, contact only.
- **Login flow**: looks up `profiles` by email (`findProfileByIdentifier`); auto-creates missing rows for legacy accounts from signup metadata (`syncProfileForTesting`, test mode). "Remember me" chooses `localStorage` vs `sessionStorage` (`dhamin_session`).
- **Signup**: `signUp` with email + user_metadata; profile via `syncProfileForTesting` because `ENABLE_AUTH_VERIFICATION = false` (users go straight to `/home`). With the flag on: OTP via `signInWithOtp` + `verifyOtp`, then RPC `auth_sync_profile`.
- **Password reset**: `resetPasswordForEmail` → `verifyOtp` (recovery) → `updateUser`. **Logout**: `signOut()` + clearing session storage.
- `profiles` columns: `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, `created_at`, **`is_admin` (boolean, default false)**. Legacy `profiles.password` column dropped. No verification-status column — code-flag only.
- **Admin access model**: `profiles.is_admin` flag in DB (no hardcoded credentials); currently granted to exactly one account (owner email, matched case-insensitively via `lower(email)`). Route guard in `src/App.tsx`: logged-in AND profile `is_admin === true`, checked from DB after login. `is_admin` not exposed through app-level select/update privileges.
- **Guarantees RLS tightened**: admin (is_admin) can read/update all and delete; regular authenticated users restricted to their own rows; guest payment flow unaffected.
- **Guarantee/deal schema fixes (recurring root cause — 4 occurrences)**: missing insert columns (`payment_status`, duration fields, phone fields), `duration_days` NOT NULL blocking optional duration, missing `paid_at` column — all fixed via migrations. **Lesson: migrations routinely miss the live project — always verify applied schema on the connected project before debugging insert/update logic.**
- WhatsApp usage is support/share buttons only — not auth.
- Client-side strength meter supplements server password policy; rejections mapped to descriptive Arabic messages. No silent error swallowing.
- Minimal-touch UI fixes: change only the target element, match shared styles first; typecheck + build as verification gates. Watch Arabic string quoting in DB migrations.
- Env values never recorded in memory; hardcoded Supabase fallbacks exist after `.env` loading failed in preview; `.env` optional.

## Open questions & assumptions

- `bank_accounts` and `payment_accounts` RLS still open (unchanged) — tightening proposed but deferred to avoid breaking app flows.
- Whether `.env` config is abandoned or fallbacks are only a safety net is unresolved.
- Verification-disabled mode is test-only; real deployment needs re-enabled email/OTP verification with SMTP + custom domain.
- `syncProfileForTesting` writes with anon privileges — must be disabled before launch.
- Auto-created profile rows for legacy accounts assume signup metadata name/phone suffice.
- Verify no other pending migrations are unapplied on the live DB (phone-canonicalization migration suspected missing).
- No `is_admin` RLS-restricted access path yet (no admin RPC/edge function); admin reads go via normal client session. Single-admin assumption; admin management UI/audit trail absent.
- DB verification-status field remains candidate future work.