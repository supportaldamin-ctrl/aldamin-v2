# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase — a deals/guarantees platform with user profiles, bank accounts, and payment accounts.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout. Key routes: `/home`, deals pages, admin.
- Post-payment buyer registration unified with the normal signup flow.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Weak-password rejections surface a specific Arabic message (min 8 chars, digits, upper/lowercase).
- Auth screens: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up has a live 4-segment password strength meter (Arabic labels, red/orange/green), only on sign-up.
- Phone field on sign-up is optional.
- Buyer flow: logged-in users who pick the buyer role and complete the form go straight to payment confirmation ("تم تأكيد الدفع بنجاح") — the signup modal is shown only to guests/unauthenticated users.
- Share button on deals shows the counterparty per role: seller sees "شارك مع المشتري", buyer sees "شارك مع البائع" (was previously showing the wrong party).
- Guarantee creation succeeds from either role (buyer or seller) and appears on `/home` immediately; duration field may be left empty.

## Decisions, constraints & rationale

- Supabase is the sole backend; connection in `src/lib/supabase.ts`, UI in `src/App.tsx`. Tables: `profiles`, `guarantees` (deals), `bank_accounts`, `payment_accounts`.
- **Email is the sole unique account identifier** (unique index on `lower(email)`); `phone` nullable, contact only. Sign-in via `signInWithPassword`; passwords only in Supabase Auth.
- **Login flow**: looks up `profiles` by email (`findProfileByIdentifier`); auto-creates missing rows for legacy accounts from signup metadata (`syncProfileForTesting`, test mode). "Remember me" chooses `localStorage` vs `sessionStorage` (`dhamin_session`).
- **Signup**: `signUp` with email + user_metadata; profile written via `syncProfileForTesting` because `ENABLE_AUTH_VERIFICATION = false` (users go straight to `/home`). With the flag on: OTP via `signInWithOtp` + `verifyOtp`, then RPC `auth_sync_profile`.
- **Password reset**: `resetPasswordForEmail` → `verifyOtp` (recovery) → `updateUser`. **Logout**: `signOut()` + clearing session storage.
- `profiles` columns: `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, `created_at`. Legacy `profiles.password` column dropped via migration. No verification-status column — code-flag only. RPCs restricted to authenticated users.
- **Guarantee-creation fixes (recurring root cause)**:
  - Insert was sending columns missing on live DB (`payment_status`, `duration_value`, `duration_unit`, `seller_phone`, `buyer_phone`); fixed via safe migration (`payment_status` defaults "unpaid" with check constraint, duration in hours/days).
  - Later failure with buyer role: legacy `duration_days` NOT NULL constraint blocked empty duration; migration reapplied, duration now optional.
  - **Lesson (3rd occurrence): migrations routinely miss the live project — always verify applied schema on the connected project before debugging insert logic.**
- WhatsApp usage is support/share buttons only — not auth.
- Client-side strength meter supplements server password policy; rejections mapped to descriptive Arabic messages. No silent error swallowing.
- Minimal-touch UI fixes: change only the target element, match shared styles first; typecheck + build as verification gates. Watch Arabic string quoting in DB migrations.
- Env values never recorded in memory; hardcoded Supabase fallbacks exist after `.env` loading failed in preview; `.env` optional.

## Open questions & assumptions

- RLS loose for production: `profiles` grants are demo-mode; other tables may allow anonymous read/write — tightening proposed, not yet approved.
- Whether `.env` config is abandoned or fallbacks are only a safety net is unresolved.
- Verification-disabled mode is test-only; real deployment needs re-enabled email/OTP verification with SMTP + custom domain.
- `syncProfileForTesting` writes with anon privileges — must be disabled before launch.
- Auto-created profile rows for legacy accounts assume signup metadata name/phone suffice.
- Verify no other pending migrations are unapplied on the live DB (phone-canonicalization migration suspected missing).
- DB verification-status field remains candidate future work.