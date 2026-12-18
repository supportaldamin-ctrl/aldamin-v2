/*
# Qualify gen_random_bytes in auth RPCs (extensions schema)

1. Plain-English explanation
- Same resolution issue as digest(): `gen_random_bytes()` lives in the
  `extensions` schema on this project and could not be resolved from the
  functions' `search_path = public`, so account creation failed at runtime.
- Fix: call `extensions.gen_random_bytes(...)` explicitly in all three
  functions. Nothing else changes.

2. Modified Tables
- None. Only function bodies are replaced.

3. Security
- Unchanged: SECURITY DEFINER, fixed search_path, hashed password compare,
  safe-columns-only outputs, same grants.

4. Important Notes
- Idempotent: CREATE OR REPLACE FUNCTION, safe to re-run on an empty DB.
- After this fix every symbol the functions use is either pg_catalog
  built-in (split_part, trim, coalesce, char_length) or explicitly
  schema-qualified (extensions.digest, extensions.gen_random_bytes).
*/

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

  SELECT * INTO v_existing FROM public.profiles pr
  WHERE pr.phone = p_phone LIMIT 1;
  IF v_existing.id IS NOT NULL THEN
    RAISE EXCEPTION 'هذا الرقم مسجل مسبقاً. يمكنك الانتقال إلى تسجيل الدخول.';
  END IF;

  v_salt := encode(extensions.gen_random_bytes(16), 'hex');
  INSERT INTO public.profiles (phone, display_name, password)
  VALUES (p_phone, p_display_name, v_salt || '$' || encode(extensions.digest(v_salt || ':' || p_password, 'sha256'), 'hex'))
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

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

  SELECT * INTO v_row FROM public.profiles pr WHERE pr.phone = p_phone LIMIT 1;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'لا يوجد حساب بهذا الرقم. أنشئ حساباً جديداً من تبويب «حساب جديد».';
  END IF;

  -- Split stored `salt$hash` and recompute the digest with the same salt.
  v_salt := split_part(v_row.password, '$', 1);
  v_hash := encode(extensions.digest(v_salt || ':' || p_password, 'sha256'), 'hex');

  IF v_hash <> split_part(v_row.password, '$', 2) THEN
    RAISE EXCEPTION 'كلمة السر غير صحيحة. حاول مرة أخرى.';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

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

  SELECT * INTO v_existing FROM public.profiles pr
  WHERE pr.phone = p_phone LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    -- Verify password to confirm identity before saving bank details.
    IF split_part(v_existing.password, '$', 2)
       <> encode(extensions.digest(split_part(v_existing.password, '$', 1) || ':' || p_password, 'sha256'), 'hex') THEN
      RAISE EXCEPTION 'هذا الرقم مسجل مسبقاً بكلمة سر مختلفة. استخدم تبويب «تسجيل الدخول» من الشاشة الرئيسية.';
    END IF;
    UPDATE public.profiles
    SET bank = p_bank, bank_account = p_bank_account
    WHERE id = v_existing.id
    RETURNING * INTO v_row;
  ELSE
    v_salt := encode(extensions.gen_random_bytes(16), 'hex');
    INSERT INTO public.profiles (phone, display_name, password, bank, bank_account)
    VALUES (p_phone, p_display_name, v_salt || '$' || encode(extensions.digest(v_salt || ':' || p_password, 'sha256'), 'hex'), p_bank, p_bank_account)
    RETURNING * INTO v_row;
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.auth_sign_up(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_sign_in(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_register_buyer(text, text, text, text, text) TO anon, authenticated;
