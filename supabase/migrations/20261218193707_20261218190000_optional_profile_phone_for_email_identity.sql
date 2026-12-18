/*
# Make profile phone optional for email-first authentication

1. Purpose
- Keep the Supabase email address as the only unique account identity.
- Allow users to create an account without providing a phone number during
  testing or when phone contact details are not yet available.
- Preserve phone storage and deal communication for users who do provide it.

2. Modified Tables
- `public.profiles`
  - Allow `phone` to be NULL.
  - Keep the existing uniqueness rule for non-NULL phone values; PostgreSQL
    permits multiple NULL values under the existing unique constraint.
  - Preserve all existing rows, email values, deal links, bank details, and
    display names.

3. Modified Authentication Helper
- `public.auth_sync_profile`
  - Accept an empty or NULL phone value.
  - Match existing profiles by email first, then by phone only when a phone is
    supplied.
  - Keep the verified Supabase email check and the existing authenticated-only
    execution grant.

4. Security
- Email uniqueness remains enforced by the existing case-insensitive unique
  index on `lower(email)`.
- No approval, pending-approval, or manual-admin login state is introduced.
- No RLS policies or public grants are widened by this migration.

5. Important Notes
- No columns or records are deleted.
- Password authentication remains handled by Supabase Auth.
- The application will continue to store a phone number whenever the user
  supplies one for deal communication.
*/

ALTER TABLE public.profiles
  ALTER COLUMN phone DROP NOT NULL;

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
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  v_email := lower(trim(coalesce(p_email, '')));
  v_phone := NULLIF(trim(coalesce(p_phone, '')), '');
  v_name := trim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));
  v_verified_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));

  IF v_email = '' OR position('@' in v_email) < 2 THEN
    RAISE EXCEPTION 'أدخل بريداً إلكترونياً صحيحاً.';
  END IF;
  IF v_verified_email <> v_email THEN
    RAISE EXCEPTION 'لا يمكن ربط الحساب إلا بالبريد المسجل في الجلسة.';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'يرجى إدخال اسمك الكامل.';
  END IF;

  SELECT pr.* INTO v_row
  FROM public.profiles pr
  WHERE lower(pr.email) = v_email
  LIMIT 1;

  IF v_row.id IS NULL AND v_phone IS NOT NULL THEN
    SELECT pr.* INTO v_row
    FROM public.profiles pr
    WHERE pr.phone = v_phone
    LIMIT 1;
  END IF;

  IF v_row.id IS NULL THEN
    IF NOT p_create_profile THEN
      RAISE EXCEPTION 'لا يوجد حساب بهذا البريد. أنشئ حساباً جديداً من تبويب «حساب جديد».';
    END IF;

    INSERT INTO public.profiles (email, phone, display_name)
    VALUES (v_email, v_phone, v_name)
    RETURNING * INTO v_row;
  ELSE
    IF v_row.email IS NOT NULL AND lower(v_row.email) <> v_email THEN
      RAISE EXCEPTION 'رقم الهاتف مرتبط ببريد إلكتروني آخر. استخدم البريد المسجل.';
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