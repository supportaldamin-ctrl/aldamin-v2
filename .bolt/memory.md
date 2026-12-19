# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase — a deals/guarantees platform with user profiles, bank accounts, and payment accounts.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout. Key routes: `/home`, `/admin`, deals pages.
- Post-payment buyer registration unified with the normal signup flow.
- Admin Dashboard at `/admin` for platform administration.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Auth screens: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up has a live 4-segment password strength meter (Arabic labels, red/orange/green). Phone field optional.
- Buyer flow: logged-in users who pick the buyer role and complete the form go straight to payment confirmation ("تم تأكيد الدفع بنجاح" with confirmation time + receipt number) — signup modal only for guests.
- Share button on deals shows counterparty per role: seller "شارك مع المشتري", buyer "شارك مع البائع".
- Guarantee creation succeeds from either role, appears on `/home` immediately; duration optional.
- Admin routing: admins are redirected straight to the Admin Dashboard from any page after login; the normal user home (رقم العملية والبحث layout) is never shown to them. Non-admins see the Arabic "هذه الصفحة مخصصة للمدير فقط" access-denied view with a back-home button. Logout button lives inside the Admin Dashboard.

## Decisions, constraints & rationale

- Supabase is the sole backend; connection in `src/lib/supabase.ts`, UI in `src/App.tsx`. Tables: `profiles`, `guarantees` (deals), `bank_accounts`, `payment_accounts`.
- **Email is the sole unique account identifier** (unique index on `lower(email)`); `phone` nullable, contact only.
- **Login flow**: Supabase Auth email + password only; looks up `profiles` by email (`findProfileByIdentifier`); auto-creates missing rows for legacy accounts from signup metadata (`syncProfileForTesting`, test mode). "Remember me" chooses `localStorage` vs `sessionStorage` (`dhamin_session`).
- **Signup**: `signUp` with email + user_metadata; profile via `syncProfileForTesting` because `ENABLE_AUTH_VERIFICATION = false` (users go straight to `/home`). With the flag on: OTP via `signInWithOtp` + `verifyOtp`, then RPC `auth_sync_profile`.
- **Password reset**: `resetPasswordForEmail` → `verifyOtp` (recovery) → `updateUser`. **Logout**: `signOut()` + clearing session storage.
- `profiles` columns: `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, `created_at`, **`is_admin` (boolean, default false)**. Legacy `profiles.password` column dropped.
- **Admin access model**: `profiles.is_admin` flag; single admin account (`hashcaash@gmail.com`, matched case-insensitively). All legacy phone+password admin login logic removed — Supabase Auth is the only admin auth path. Route guard in `src/App.tsx`: logged-in AND `is_admin === true`.
- **RLS pattern for protected columns**: `is_admin` is not selectable by app roles; a security-definer DB function `current_user_is_admin()` encapsulates the check — used by the four `guarantees` policies (select/insert/update/delete) and the Admin page.
- **Guarantees RLS**: admin can read/update/delete all; regular authenticated users restricted to their own rows; guest payment flow unaffected.
- **Profile-ID↔auth-UID mismatch fix (major)**: legacy test-mode accounts had `profiles.id` ≠ `auth.uid()`, so RLS (`auth.uid()`-based) rejected guarantee inserts with generic "حدث خطأ أثناء الحفظ". Fixed by remapping each `profiles.id` to the matching auth user's UID; child rows (`guarantees`, `bank_accounts`) followed via FKs now enforced as ON UPDATE CASCADE. All accounts verified linked; no orphaned deals. Rationale: keep RLS strictly `auth.uid()`-based rather than relaxing policies.
- **Guarantee/deal schema fixes (recurring root cause)**: missing insert columns (`payment_status`, duration fields, phone fields), `duration_days` NOT NULL, missing `paid_at` — fixed via migrations. **Lesson: migrations routinely miss the live project — always verify applied schema before debugging insert/update logic.**
- WhatsApp usage is support/share buttons only — not auth.
- Client-side strength meter supplements server password policy; rejections mapped to descriptive Arabic messages. No silent error swallowing.
- Minimal-touch UI fixes: change only the target element, match shared styles first; typecheck + build as verification gates. Watch Arabic string quoting in DB migrations.
- Env values never recorded in memory; hardcoded Supabase fallbacks exist after `.env` loading failed in preview; `.env` optional.

## Open questions & assumptions

- `bank_accounts` and `payment_accounts` RLS still open — tightening proposed but deferred to avoid breaking app flows.
- Whether `.env` config is abandoned or fallbacks are only a safety net is unresolved.
- Verification-disabled mode is test-only; real deployment needs re-enabled email/OTP verification with SMTP + custom domain.
- `syncProfileForTesting` writes with anon privileges — must be disabled before launch (it was the original source of the ID-mismatch corruption).
- Auto-created profile rows for legacy accounts assume signup metadata name/phone suffice.
- Verify no other pending migrations are unapplied on the live DB (phone-canonicalization migration suspected missing).
- Single-admin assumption; no admin management UI/audit trail. Admin reads go via normal client session through the safe RPC — no dedicated admin edge function.
- DB verification-status field remains candidate future work.