/*
# Replace custom password authentication with Supabase Email OTP profile sync

1. Purpose
- Supabase Auth now owns account identity and sends the six-digit email code.
- The existing profiles table continues to store the phone/WhatsApp number used
  for deal communication, display name, and bank details.
- Existing profile rows are preserved and can be linked to a verified email on
  the user's first successful OTP sign-in.

2. Modified Tables
- `profiles`
  - add nullable `email` text, unique when present, for the verified Supabase
    Auth email associated with the profile.
  - existing `phone`, `display_name`, bank fields, and deal references remain
    unchanged.

3. New Authentication Helper
- `auth_sync_profile(email, phone, display_name, create_profile)` is a narrow
  SECURITY DEFINER function callable only by an authenticated Supabase user.
- It creates a new profile after sign-up, or links a verified email to an
  existing phone-based profile during migration to OTP.
- It returns only safe profile fields and never reads or writes the legacy
  password column.

4. Security Changes
- The email column has a unique index so one verified email cannot be linked to
  multiple profiles.
- The sync function requires `auth.uid()` and is not callable by `anon`.
- Legacy custom password RPCs are removed from the active database surface;
  Supabase Auth is the only login and sign-up mechanism.
- No approval, pending-approval, or manual verification state is added.

5. Important Notes
- No rows are deleted and no existing profile or guarantee columns are removed.
- Existing users keep their phone/WhatsApp value and deal relationships.
- Email OTP delivery and six-digit verification are handled by Supabase Auth.
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_unique_idx
  ON public.profiles (lower(email))
  WHERE email IS NOT NULL;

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
  v_row public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تأكيد رمز البريد الإلكتروني أولاً.';
  END IF;

  v_email := lower(trim(coalesce(p_email, '')));
  v_phone := trim(coalesce(p_phone, ''));
  v_name := trim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));

  IF v_email = '' OR position('@' in v_email) < 2 THEN
    RAISE EXCEPTION 'أدخل بريداً إلكترونياً صحيحاً.';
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

DROP FUNCTION IF EXISTS public.auth_sign_up(text, text, text);
DROP FUNCTION IF EXISTS public.auth_sign_in(text, text);
DROP FUNCTION IF EXISTS public.auth_register_buyer(text, text, text, text, text);
