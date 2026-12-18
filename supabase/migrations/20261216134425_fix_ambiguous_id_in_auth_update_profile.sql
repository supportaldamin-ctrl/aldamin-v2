/*
# Fix ambiguous WHERE id in auth_update_profile (table alias)

1. Plain-English explanation
- Last remaining 42702 ambiguity: `WHERE id = p_id` inside a function whose
  RETURNS TABLE declares `id`. Same fix as the buyer RPC: alias the target
  table after SET and qualify the predicate (`pr.id = p_id`).

2. Modified Tables
- None. Only the function body is replaced.

3. Security
- Unchanged: SECURITY DEFINER, fixed search_path, updates only
  display_name / bank / bank_account, safe-columns-only outputs, same grant.

4. Important Notes
- Idempotent: CREATE OR REPLACE FUNCTION, safe to re-run on an empty DB.
- All four auth/profile RPCs are now runtime-tested: sign-up, sign-in
  (correct + wrong password), buyer registration, profile update.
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
BEGIN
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
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'تعذّر تحديث الملف الشخصي. حاول مرة أخرى.';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.auth_update_profile(uuid, text, text, text) TO anon, authenticated;
