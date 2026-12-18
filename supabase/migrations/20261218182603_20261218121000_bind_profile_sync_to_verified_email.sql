/*
# Bind profile synchronization to the verified Supabase email

1. Purpose
- Ensure a verified OTP session can only synchronize the email address that
  Supabase Auth verified for that session.

2. Modified Authentication Helper
- Replace `auth_sync_profile` with the same profile creation and migration
  behavior, plus an explicit comparison against the authenticated JWT email.
- Existing phone/WhatsApp profile values and deal links remain unchanged.

3. Security
- Authenticated users cannot pass a different email to the profile sync RPC.
- The function remains unavailable to anonymous callers and never exposes or
  writes the legacy password column.

4. Important Notes
- No rows are deleted and no table columns are removed.
- This migration is idempotent and safe to apply after the Email OTP migration.
*/

CREATE OR REPLACE FUNCTION public.auth_sync_profile(
  p_email text,
  p_phone text,
  p_display_name text,
  p_create_profile boolean
)
RETURNS TABLE (
  id uuid,
  email text,
  phone text,
  display_name text,
  bank text,
  bank_account text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_phone text;
  v_name text;
  v_verified_email text;
  v_row public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تأكيد رمز البريد الإلكتروني أولاً.';
  END IF;

  v_email := lower(trim(coalesce(p_email, '')));
  v_phone := trim(coalesce(p_phone, ''));
  v_name := trim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));
  v_verified_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));

  IF v_email = '' OR position('@' in v_email) < 2 THEN
    RAISE EXCEPTION 'أدخل بريداً إلكترونياً صحيحاً.';
  END IF;
  IF v_verified_email <> v_email THEN
    RAISE EXCEPTION 'لا يمكن ربط الحساب إلا بالبريد الذي تم تأكيده.';
  END IF;
  IF v_phone = '' THEN
    RAISE EXCEPTION 'يرجى إدخال رقم الهاتف.';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'يرجى إدخال اسمك الكامل.';
  END IF;

  SELECT pr.* INTO v_row
  FROM public.profiles pr
  WHERE lower(pr.email) = v_email
  LIMIT 1;

  IF v_row.id IS NULL THEN
    SELECT pr.* INTO v_row
    FROM public.profiles pr
    WHERE pr.phone = v_phone
    LIMIT 1;
  END IF;

  IF v_row.id IS NULL THEN
    IF NOT p_create_profile THEN
      RAISE EXCEPTION 'لا يوجد حساب مرتبط بهذا الرقم. أنشئ حساباً جديداً من تبويب «حساب جديد».';
    END IF;

    INSERT INTO public.profiles (email, phone, display_name)
    VALUES (v_email, v_phone, v_name)
    RETURNING * INTO v_row;
  ELSE
    IF v_row.email IS NOT NULL AND lower(v_row.email) <> v_email THEN
      RAISE EXCEPTION 'هذا الرقم مرتبط ببريد إلكتروني آخر. استخدم البريد المسجل.';
    END IF;

    UPDATE public.profiles pr
    SET email = v_email,
        display_name = CASE WHEN v_name <> '' THEN v_name ELSE pr.display_name END
    WHERE pr.id = v_row.id
    RETURNING * INTO v_row;
  END IF;

  RETURN QUERY
  SELECT v_row.id, v_row.email, v_row.phone, v_row.display_name,
         v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auth_sync_profile(text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.auth_sync_profile(text, text, text, boolean) TO authenticated;
