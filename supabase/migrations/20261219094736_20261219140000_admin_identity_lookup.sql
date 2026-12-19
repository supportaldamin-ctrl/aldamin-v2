/*
# Make admin lookup follow the authenticated identity

1. Existing Tables
- Ensures `profiles.is_admin` exists as a boolean with a default of false.
- No existing table, row, or user account is deleted or recreated.

2. Admin Data
- Sets `is_admin = true` for the profile whose email matches `hashcaash@gmail.com` case-insensitively.

3. Security
- Adds `current_user_is_admin_by_identity(uuid)`, a SECURITY DEFINER function.
- The function first checks the authenticated user's `profiles.id` against the supplied Auth user id.
- If that profile row does not exist, it falls back to the lower-cased email in the authenticated JWT.
- The supplied id must equal `auth.uid()`, so another user's id cannot be used to request an admin result.
- Grants the function only to authenticated users and revokes public and anonymous execution.

4. Important Notes
- The admin flag is still checked in the database, not trusted from browser storage or user metadata.
- No password is stored, checked, or hardcoded by this migration.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'is_admin'
  ) THEN
    ALTER TABLE public.profiles
      ADD COLUMN is_admin boolean NOT NULL DEFAULT false;
  END IF;
END $$;

ALTER TABLE public.profiles
  ALTER COLUMN is_admin SET DEFAULT false;

UPDATE public.profiles
SET is_admin = true
WHERE lower(email) = 'hashcaash@gmail.com';

CREATE OR REPLACE FUNCTION public.current_user_is_admin_by_identity(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_found boolean;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS NULL OR auth.uid() <> p_user_id THEN
    RETURN false;
  END IF;

  SELECT is_admin, true
  INTO v_is_admin, v_found
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;

  IF v_found THEN
    RETURN COALESCE(v_is_admin, false);
  END IF;

  SELECT is_admin
  INTO v_is_admin
  FROM public.profiles
  WHERE lower(email) = lower(auth.jwt() ->> 'email')
  LIMIT 1;

  RETURN COALESCE(v_is_admin, false);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_is_admin_by_identity(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_admin_by_identity(uuid) TO authenticated;
