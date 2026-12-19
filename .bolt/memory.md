# Project memory

## Product intent & audience

- Vite + React app ("الضامن") backed by Supabase — a deals/guarantees platform with user profiles, bank accounts, and payment accounts.
- Arabic-speaking audience; all UI and user-facing messages in Arabic. RTL layout throughout. Key routes: `/home`, deals pages, admin.

## Brand personality & voice

- Not yet established.

## Visual design & UX direction

- Errors: clear Arabic messages with the real cause; full details (code/message) to console only. Shared form error styling: light red background, clear border, RTL alignment, screen-reader support.
- Weak-password rejections surface a specific Arabic message (min 8 chars, digits, upper/lowercase).
- Auth screens have three modes: Sign In, Sign Up, Forgot Password. Password visibility uses independent Eye/EyeOff toggles per field (shared `type="button"` component, keyboard accessible, Arabic aria-labels).
- Sign-up has a live 4-segment password strength meter (Arabic labels "ضعيفة جداً"/"ضعيفة"/"متوسطة"/"قوية", red/orange/green), only on sign-up.
- Phone field on sign-up is optional (copy no longer claims it is mandatory).
- Post-payment buyer registration unified with the normal signup flow.

## Decisions, constraints & rationale

- Supabase is the sole backend store; connection in `src/lib/supabase.ts`, UI in `src/App.tsx`. Tables: `profiles`, `guarantees`, `bank_accounts`, `payment_accounts`.
- **Email is the sole unique account identifier** (unique index on `lower(email)`); `phone` nullable and used for contact only; sign-in is email+password via `signInWithPassword`. Passwords live only in Supabase Auth; legacy `profiles.password` column is nullable and unused (dropping its NOT NULL constraint fixed broken signups; column kept, cleanup later).
- **Login flow**: looks up the `profiles` row by email (`findProfileByIdentifier`); if auth succeeds but the row is missing (legacy partial accounts), it is auto-created from signup metadata (`syncProfileForTesting` in test mode). "Remember me" chooses `localStorage` vs `sessionStorage` (`dhamin_session` key).
- **Signup**: `signUp` with email + user_metadata (name/phone); profile row written via `syncProfileForTesting` because `ENABLE_AUTH_VERIFICATION = false` (email/OTP verification temporarily disabled; users go straight to `/home`). With the flag on: OTP via `signInWithOtp` + `verifyOtp`, then RPC `auth_sync_profile`.
- **Password reset**: `resetPasswordForEmail` → `verifyOtp` (type `recovery`) → `updateUser`. **Logout**: `signOut()` + clearing session storage (in `App.tsx`).
- `profiles` columns: `id`, `email`, `phone`, `display_name`, `bank`, `bank_account`, `created_at`. No verification-status column in DB — verification is code-flag controlled only. RPCs `auth_sync_profile` / `auth_update_profile` restricted to authenticated users.
- Grants fix earlier: live project's `profiles` lacked anon grants (migrations had gone to an old project); restricted column grants + demo-mode policies applied. Lesson: verify schema/grants on the actual connected project.
- No leftover Clerk/Resend/phone-to-email traces. WhatsApp usage is support/share buttons only (`WhatsAppSupportButton`, `WHATSAPP_SUPPORT_NUMBER`, `buildWhatsAppLink`) — not auth. Old hashed-password migration files remain but their DB functions are removed.
- Client-side strength meter supplements the server password policy; rejections mapped to descriptive Arabic messages. No silent error swallowing.
- Minimal-touch UI fixes: change only the target element, match shared styles first; typecheck + build are verification gates. Watch Arabic string quoting in DB migrations.
- Env values never recorded in memory; hardcoded Supabase fallbacks exist after `.env` loading failed in preview; `.env` optional.

## Open questions & assumptions

- RLS loose for production: `profiles` grants are demo-mode; other tables may allow anonymous read/write — tightening proposed, not yet approved.
- Whether `.env` config is abandoned or fallbacks are only a safety net is unresolved.
- Verification-disabled mode is test-only; real deployment needs re-enabled email/OTP verification with SMTP + custom domain.
- `syncProfileForTesting` writes to `profiles` with anon privileges — must be disabled before launch.
- Auto-created profile rows for legacy accounts assume name/phone from signup metadata suffice.
- Earlier blank preview assumed caused solely by missing Supabase config at startup.
- Legacy `profiles.password` column cleanup and adding a DB verification-status field are candidate future work.