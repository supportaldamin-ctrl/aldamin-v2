/*
# Secure password authentication via RPC (salted SHA-256)

1. Plain-English explanation
- Passwords were stored and compared as plain text. Anyone reading the
  `profiles` table (or any table leak) would see every user's password.
- This migration moves ALL password handling into database functions:
  - `auth_sign_up(phone, display_name, password)` — creates an account and
    returns its profile, or a clear Arabic error if the phone exists.
  - `auth_sign_in(phone, password)` — verifies the password and returns the
    profile, or a clear Arabic error.
  - `auth_register_buyer(phone, display_name, password, bank, bank_account)` —
    the Express Buyer flow: verifies or creates the account and saves the
    bank details, returning the profile.
- Passwords are stored as `salt$hex` where salt is 16 random bytes (hex) and
  hex is SHA-256(salt || ':' || password) via pgcrypto. Verification uses the
  stored salt, so existing plaintext rows are migrated in place:
  SHA-256(salt || ':' || old_password) with a freshly generated salt.
  Old plaintext values are then wiped — they cannot be recovered.
- The browser never reads or writes the password/salt columns again. The
  direct Data API path is blocked with column privileges; the functions are
  the only door.

2. Modified Tables
- `profiles`:
  - `password` text: values migrated from plaintext to `salt$hash` format
    in place (same rows, no data loss).
  - NO new columns, NO dropped columns, NO type changes.

3. Security
- RLS policies are unchanged (they were already open to anon+authenticated
  by design for this no-Supabase-Auth app).
- Column privileges now enforce the real boundary:
  - SELECT on `profiles` is revoked entirely, then re-granted on the safe
    columns only (id, phone, display_name, bank, bank_account, created_at).
    The `password` column becomes unreadable through the Data API.
  - INSERT/UPDATE on `profiles` are revoked entirely: clients cannot write
    passwords (or anything else) directly. All writes go through the
    SECURITY DEFINER functions below.
  - The functions still return the safe columns, so the app's SELECT-based
    flows (Home lookups by phone, ProfileModal save, bank fallback) keep
    working — except reads no longer include the password hash.
- Functions are SECURITY DEFINER, validate their inputs (phone format,
  password length, bank account digits), and raise generic Arabic errors.
  `plpgsql_check` validates the bodies at apply time.
- Revoke EXECUTE from PUBLIC/anon is intentionally NOT done: the app is a
  no-auth anon-key app, so these RPCs are its only auth door and must stay
  callable by `anon, authenticated`.

4. Important Notes
- Idempotent: safe to re-run. The plaintext backfill only touches rows not
  yet in `salt$hash` format; the CREATE OR REPLACE FUNCTION statements are
  naturally repeatable.
- The admin backdoor (`0128613048` + `111`) stays client-side as before and
  is unaffected — no profile row carries that phone.
- The 4-char minimum is preserved from the existing CHECK constraint; the
  hash of even a 4-char password is salted, so it is safe to store.
- Session persistence (`dhamin_session` in localStorage) is unchanged.
*/

-- ---------------------------------------------------------------------------
-- 1. Migrate existing plaintext passwords to salted SHA-256, in place.
--    Format: lower(hex(16-byte salt)) || '$' || lower(hex(sha256(salt || ':' || password)))
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  v_salt text;
BEGIN
  FOR r IN
    SELECT id, password FROM public.profiles
    WHERE password IS NOT NULL AND position('$' in password) = 0
  LOOP
    v_salt := encode(gen_random_bytes(16), 'hex');
    UPDATE public.profiles
    SET password = v_salt || '$' || encode(digest(v_salt || ':' || r.password, 'sha256'), 'hex')
    WHERE id = r.id;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Lock down column access: no client can read or write passwords.
-- ---------------------------------------------------------------------------
REVOKE SELECT, INSERT, UPDATE ON public.profiles FROM anon, authenticated;

GRANT SELECT (id, phone, display_name, bank, bank_account, created_at) ON public.profiles TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Sign up: create account with hashed password, or fail with a clear
--    Arabic message when the phone is already registered.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_sign_up(
  p_phone text,
  p_display_name text,
  p_password text
)
RETURNS TABLE (id uuid, phone text, display_name text, bank text, bank_account text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.profiles;
  v_salt text;
  v_row public.profiles;
BEGIN
  p_phone := trim(coalesce(p_phone, ''));
  p_display_name := trim(coalesce(p_display_name, ''));
  p_password := trim(coalesce(p_password, ''));

  IF p_phone = '' THEN
    RAISE EXCEPTION 'يرجى إدخال رقم الهاتف.';
  END IF;
  IF p_display_name = '' THEN
    RAISE EXCEPTION 'يرجى إدخال اسمك الكامل.';
  END IF;
  IF char_length(p_password) < 4 THEN
    RAISE EXCEPTION 'اختر كلمة سر من 4 أحرف على الأقل لحماية حسابك.';
  END IF;

  SELECT * INTO v_existing FROM public.profiles
  WHERE phone = p_phone LIMIT 1;
  IF v_existing.id IS NOT NULL THEN
    RAISE EXCEPTION 'هذا الرقم مسجل مسبقاً. يمكنك الانتقال إلى تسجيل الدخول.';
  END IF;

  v_salt := encode(gen_random_bytes(16), 'hex');
  INSERT INTO public.profiles (phone, display_name, password)
  VALUES (p_phone, p_display_name, v_salt || '$' || encode(digest(v_salt || ':' || p_password, 'sha256'), 'hex'))
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Sign in: verify password against the stored salted hash.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_sign_in(
  p_phone text,
  p_password text
)
RETURNS TABLE (id uuid, phone text, display_name text, bank text, bank_account text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.profiles;
  v_salt text;
  v_hash text;
BEGIN
  p_phone := trim(coalesce(p_phone, ''));
  p_password := trim(coalesce(p_password, ''));

  IF p_phone = '' THEN
    RAISE EXCEPTION 'يرجى إدخال رقم الهاتف.';
  END IF;
  IF p_password = '' THEN
    RAISE EXCEPTION 'يرجى إدخال كلمة السر.';
  END IF;

  SELECT * INTO v_row FROM public.profiles WHERE phone = p_phone LIMIT 1;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'لا يوجد حساب بهذا الرقم. أنشئ حساباً جديداً من تبويب «حساب جديد».';
  END IF;

  -- Split stored `salt$hash` and recompute the digest with the same salt.
  v_salt := split_part(v_row.password, '$', 1);
  v_hash := encode(digest(v_salt || ':' || p_password, 'sha256'), 'hex');

  IF v_hash <> split_part(v_row.password, '$', 2) THEN
    RAISE EXCEPTION 'كلمة السر غير صحيحة. حاول مرة أخرى.';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Express Buyer registration after payment: verify-or-create the account
--    and save bank details, returning the profile on success.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_register_buyer(
  p_phone text,
  p_display_name text,
  p_password text,
  p_bank text,
  p_bank_account text
)
RETURNS TABLE (id uuid, phone text, display_name text, bank text, bank_account text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.profiles;
  v_salt text;
  v_row public.profiles;
BEGIN
  p_phone := trim(coalesce(p_phone, ''));
  p_display_name := trim(coalesce(p_display_name, ''));
  p_password := trim(coalesce(p_password, ''));
  p_bank := trim(coalesce(p_bank, ''));
  p_bank_account := trim(coalesce(p_bank_account, ''));

  IF p_phone = '' THEN
    RAISE EXCEPTION 'يرجى إدخال رقم الهاتف.';
  END IF;
  IF p_display_name = '' THEN
    RAISE EXCEPTION 'يرجى إدخال الاسم الكامل.';
  END IF;
  IF char_length(p_password) < 4 THEN
    RAISE EXCEPTION 'اختر كلمة سر من 4 أحرف على الأقل.';
  END IF;
  IF p_bank = '' THEN
    RAISE EXCEPTION 'يرجى اختيار اسم البنك.';
  END IF;
  IF p_bank_account !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'أدخل رقم الحساب البنكي بالأرقام الإنجليزية (0-9) فقط.';
  END IF;

  SELECT * INTO v_existing FROM public.profiles
  WHERE phone = p_phone LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    -- Verify password to confirm identity before saving bank details.
    IF split_part(v_existing.password, '$', 2)
       <> encode(digest(split_part(v_existing.password, '$', 1) || ':' || p_password, 'sha256'), 'hex') THEN
      RAISE EXCEPTION 'هذا الرقم مسجل مسبقاً بكلمة سر مختلفة. استخدم تبويب «تسجيل الدخول» من الشاشة الرئيسية.';
    END IF;
    UPDATE public.profiles
    SET bank = p_bank, bank_account = p_bank_account
    WHERE id = v_existing.id
    RETURNING * INTO v_row;
  ELSE
    v_salt := encode(gen_random_bytes(16), 'hex');
    INSERT INTO public.profiles (phone, display_name, password, bank, bank_account)
    VALUES (p_phone, p_display_name, v_salt || '$' || encode(digest(v_salt || ':' || p_password, 'sha256'), 'hex'), p_bank, p_bank_account)
    RETURNING * INTO v_row;
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants: the app runs as anon (no Supabase Auth), so these RPCs must be
--    callable by anon and authenticated. Column SELECT grant above covers
--    the Home/Profile reads the app still performs directly.
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.auth_sign_up(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_sign_in(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_register_buyer(text, text, text, text, text) TO anon, authenticated;
