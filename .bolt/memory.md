# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase — a deals/guarantees platform with user profiles, bank accounts, and payment accounts.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout. Key routes: `/home`, `/admin`, deals pages.
- Admin Dashboard at `/admin` for platform administration.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Auth screens: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up has a live 4-segment password strength meter (Arabic labels, red/orange/green). Phone field optional.
- Buyer flow: logged-in buyers who complete the form go to payment confirmation ("تم تأكيد الدفع بنجاح" with confirmation time + receipt number); signup modal only for guests, with no verification-code step.
- Share button on deals shows counterparty per role: seller "شارك مع المشتري", buyer "شارك مع البائع".
- Guarantee creation succeeds from either role, appears on `/home` immediately; duration optional.
- Admin routing: admins are redirected straight to the Admin Dashboard from any page after login; normal user home never shown to them. Non-admins see the Arabic "هذه الصفحة مخصصة للمدير فقط" access-denied view with a back-home button. Logout button lives inside the Admin Dashboard.

## Decisions, constraints & rationale

- Supabase is the sole backend; connection in `src/lib/supabase.ts`, UI in `src/App.tsx`. Tables: `profiles`, `guarantees` (deals), `bank_accounts`, `payment_accounts`.
- **Email is the sole unique account identifier** (unique index on `lower(email)`); `phone` nullable, contact only.
- **Email+password only, no verification codes**: user explicitly removed OTP/activation-code flows from signup and buyer payment. Login and signup use Supabase Auth email + password exclusively. Password reset (`resetPasswordForEmail` → `verifyOtp` recovery → `updateUser`) remains as the only OTP usage, kept for account recovery.
- **Login ordering rule (bug fix)**: login must authenticate via Supabase Auth first, then read/create the profile — never query `profiles` before auth (previously caused `permission denied for table profiles` for anonymous sessions). Profile created/updated post-auth via the safe documented path.
- "Remember me" chooses `localStorage` vs `sessionStorage` (`dhamin_session`). Logout: `signOut()` + clearing session storage.
- `profiles` columns: `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, `created_at`, **`is_admin` (boolean, default false)**. Legacy `profiles.password` column dropped.
- **Admin access model**: `profiles.is_admin` flag; single admin account (`hashcaash@gmail.com`, matched case-insensitively). Route guard in `src/App.tsx`: logged-in AND `is_admin === true`.
- **RLS pattern for protected columns**: `is_admin` not selectable by app roles; security-definer DB function `current_user_is_admin()` encapsulates the check — used by the four `guarantees` policies and the Admin page. Admin reads go via normal client session through this RPC — no dedicated admin edge function.
- **Guarantees RLS**: admin can read/update/delete all; regular authenticated users restricted to their own rows; guest payment flow unaffected.
- **Profile-ID↔auth-UID mismatch fix (major)**: legacy test-mode accounts had `profiles.id` ≠ `auth.uid()`; fixed by remapping `profiles.id` to the matching auth UID; child rows followed via FKs now enforced as ON UPDATE CASCADE. Rationale: keep RLS strictly `auth.uid()`-based rather than relaxing policies.
- **Guarantee/deal schema fixes (recurring root cause)**: missing insert columns, `duration_days` NOT NULL, missing `paid_at` — fixed via migrations. **Lesson: migrations routinely miss the live project — always verify applied schema before debugging insert/update logic.**
- Client-side strength meter supplements server password policy; rejections mapped to descriptive Arabic messages. No silent error swallowing.
- Minimal-touch UI fixes: change only the target element, match shared styles first; typecheck + build as verification gates. Watch Arabic string quoting in DB migrations.
- Env values never recorded in memory; hardcoded Supabase fallbacks exist after `.env` loading failed in preview; `.env` optional.

## Open questions & assumptions

- `bank_accounts` and `payment_accounts` RLS still open — tightening proposed but deferred to avoid breaking app flows.
- Whether `.env` config is abandoned or fallbacks are only a safety net is unresolved.
- Email verification is disabled; real deployment may need it re-enabled — but the user has now explicitly chosen email+password-only with no activation codes, so confirm whether verification should stay off permanently.
- The legacy `syncProfileForTesting` path (anon-privilege writes, original source of ID-mismatch corruption) — replaced by the safe post-auth profile path in login/signup; verify no remaining callers before launch.
- Verify no other pending migrations are unapplied on the live DB (phone-canonicalization migration suspected missing).
- Single-admin assumption; no admin management UI/audit trail.
- DB verification-status field remains candidate future work.