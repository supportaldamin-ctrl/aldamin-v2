/*
# Require a verified Supabase session for profile updates

1. Purpose
- Profile edits now occur only after the user has completed Email OTP.

2. Modified Authentication Helper
- Replace `auth_update_profile` with the same display-name and bank update
  behavior, but require a signed-in Supabase user whose verified email matches
  the profile being edited.

3. Security
- Anonymous callers can no longer update any profile through this RPC.
- The function remains SECURITY DEFINER with a fixed search path and only
  updates display_name, bank, and bank_account.

4. Important Notes
- No profile, phone number, bank account, or deal row is deleted.
- Existing authenticated users can continue editing their own profile.
*/

CREATE OR REPLACE FUNCTION public.auth_update_profile(
  p_id uuid,
  p_display_name text,
  p_bank text,
  p_bank_account text
)
RETURNS TABLE (id uuid, phone text, display_name text, bank text, bank_account text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.profiles;
  v_verified_email text;
BEGIN
  v_verified_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  IF auth.uid() IS NULL OR v_verified_email = '' THEN
    RAISE EXCEPTION 'يجب تأكيد رمز البريد الإلكتروني أولاً.';
  END IF;

  p_display_name := trim(coalesce(p_display_name, ''));
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'تعذّر تحديث الملف الشخصي. حاول مرة أخرى.';
  END IF;
  IF p_display_name = '' THEN
    RAISE EXCEPTION 'يرجى إدخال اسمك الكامل.';
  END IF;

  UPDATE public.profiles pr
  SET display_name = p_display_name,
      bank = trim(coalesce(p_bank, '')),
      bank_account = trim(coalesce(p_bank_account, ''))
  WHERE pr.id = p_id
    AND lower(coalesce(pr.email, '')) = v_verified_email
  RETURNING pr.id, pr.phone, pr.display_name, pr.bank, pr.bank_account, pr.created_at INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'لا يمكن تعديل هذا الملف الشخصي.';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auth_update_profile(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.auth_update_profile(uuid, text, text, text) TO authenticated;
