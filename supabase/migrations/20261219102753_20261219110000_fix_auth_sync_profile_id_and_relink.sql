/*
# Fix auth_sync_profile to key profiles to the auth user id

1. Problem
- `auth_sync_profile` inserted new profiles WITHOUT the `id` column, so the
  table default generated a random uuid instead of `auth.uid()`.
- Guarantees RLS requires `profile_id = auth.uid()`, so any guarantee created
  by such a profile failed with 42501 "new row violates row-level security
  policy" (user-visible as «حدث خطأ أثناء الحفظ»).
2. Changes
- `auth_sync_profile`: new profiles are inserted with `id = auth.uid()`; an
  existing profile whose id differs from the session user id is remapped to
  the session id (child FKs cascade) unless that id is already taken.
3. Modified tables
- `profiles`: id column default set to `auth.uid()` as a safety net.
- Data fix: the mismatched row for azoo@gmail.com is remapped to its auth id.
4. Security
- No policy or grant changes; ownership checks stay strictly `auth.uid()`-based.
*/

CREATE OR REPLACE FUNCTION public.auth_sync_profile(p_email text, p_phone text, p_display_name text, p_create_profile boolean)
RETURNS TABLE(id uuid, email text, phone text, display_name text, bank text, bank_account text, created_at timestamptz)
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

INSERT INTO public.profiles (id, email, phone, display_name)
VALUES (auth.uid(), v_email, v_phone, v_name)
RETURNING * INTO v_row;
ELSE
-- Repair legacy rows whose id drifted from the auth user id; FKs cascade
-- the change to child tables. Skip when the target id already exists.
IF v_row.id <> auth.uid() AND NOT EXISTS (
SELECT 1 FROM public.profiles pr2 WHERE pr2.id = auth.uid()
) THEN
UPDATE public.profiles pr3
SET id = auth.uid()
WHERE pr3.id = v_row.id
RETURNING * INTO v_row;
END IF;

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

ALTER TABLE public.profiles ALTER COLUMN id SET DEFAULT auth.uid();

-- Remap the one existing mismatched profile (child FKs are ON UPDATE CASCADE).
UPDATE public.profiles
SET id = '5c55c751-8dc7-4be5-bfd2-234e93d72724'
WHERE lower(email) = 'azoo@gmail.com'
AND id = 'ce646440-a2c7-4813-80d3-69a1478ca899'
AND NOT EXISTS (SELECT 1 FROM public.profiles p2 WHERE p2.id = '5c55c751-8dc7-4be5-bfd2-234e93d72724');
