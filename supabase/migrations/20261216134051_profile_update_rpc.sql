/*
# Profile update RPC (display name + bank details)

1. Plain-English explanation
- The previous migration (password_hash_rpc_auth) revoked direct
  INSERT/UPDATE on `profiles` so no client can write passwords or tamper
  with rows. The Profile screen still needs to save the user's display
  name, bank name, and bank account number — so this adds one narrow
  function for exactly that.
- `auth_update_profile(p_id, p_display_name, p_bank, p_bank_account)`
  updates only those three fields of one profile and returns the updated
  profile row (safe columns only — never the password hash).

2. Modified Tables
- None. `profiles` schema is unchanged.

3. Security
- SECURITY DEFINER, fixed search_path, validates the display name is not
  empty, and updates ONLY display_name / bank / bank_account — the password
  and phone columns are unreachable through this function.
- This is narrower than the previous open UPDATE policy (which allowed
  every column, password included, by anyone).

4. Important Notes
- Idempotent: CREATE OR REPLACE + explicit grant, safe to re-run.
- Callable by `anon, authenticated` because this app uses the anon key
  (no Supabase Auth sessions by design).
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

  UPDATE public.profiles
  SET display_name = p_display_name,
      bank = trim(coalesce(p_bank, '')),
      bank_account = trim(coalesce(p_bank_account, ''))
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'تعذّر تحديث الملف الشخصي. حاول مرة أخرى.';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.phone, v_row.display_name, v_row.bank, v_row.bank_account, v_row.created_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.auth_update_profile(uuid, text, text, text) TO anon, authenticated;
