import { createClient } from '@supabase/supabase-js';

// Fallbacks keep the preview alive when Vite starts before .env is picked up;
// these are the public URL and anon key, safe to ship to the browser.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? 'https://uixdgdchxckarvftplcc.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVpeGRnZGNoeGNrYXJ2ZnRwbGNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1ODg2NTcsImV4cCI6MjExMzE2NDY1N30.gS0CyMPKxZmIzgD_YTkLXBHSznOfQ4VOa_jIYe6WfC8';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Keep false for temporary testing; set true when email verification is ready.
export const ENABLE_AUTH_VERIFICATION = false;

export type GuaranteeStatus = 'active' | 'completed' | 'disputed';
export type PaymentStatus = 'unpaid' | 'paid' | 'verified' | 'released' | 'refunded';
export type DurationUnit = 'hours' | 'days';
export type ShippingStatus = 'pending' | 'shipped' | 'received';
export type DisputeStatus = 'open' | 'resolved' | null;
export type DisputeResolution = 'refund_buyer' | 'release_seller' | 'conditional_return' | null;
export type CancelledBy = 'buyer' | 'seller' | null;
export type ViewerRole = 'buyer' | 'seller';

export const BANKS: string[] = [
  'بنك الخرطوم',
  'بنك النيلين',
  'بنك النيل',
  'بنك فيصل',
  'البنك الإسلامي',
];

export const WHATSAPP_SUPPORT_NUMBER = '249128613048';

export function buildWhatsAppLink(message: string): string {
  return `https://wa.me/${WHATSAPP_SUPPORT_NUMBER}?text=${encodeURIComponent(message)}`;
}

export const DISPUTE_EVIDENCE_HOURS = 72;

export interface Guarantee {
  id: string;
  tx_number: string | null;
  seller_name: string;
  buyer_name: string;
  seller_phone: string | null;
  buyer_phone: string | null;
  seller_bank: string | null;
  seller_bank_account: string | null;
  buyer_bank: string | null;
  buyer_bank_account: string | null;
  item_name: string | null;
  amount: number;
  duration_days: number | null;
  duration_value: number | null;
  duration_unit: DurationUnit | null;
  status: GuaranteeStatus;
  payment_status: PaymentStatus;
  notes: string | null;
  paid_at: string | null;
  payment_ref: string | null;
  created_at: string;
  expires_at: string | null;
  admin_note: string | null;
  admin_action: string | null;
  admin_action_at: string | null;
  shipping_status: ShippingStatus;
  shipped_at: string | null;
  received_at: string | null;
  receipt_deadline: string | null;
  auto_closed_at: string | null;
  cancelled_by: CancelledBy;
  cancelled_at: string | null;
  dispute_status: DisputeStatus;
  dispute_opened_at: string | null;
  dispute_deadline: string | null;
  dispute_resolution: DisputeResolution;
  dispute_resolved_at: string | null;
  buyer_evidence: string | null;
  buyer_evidence_at: string | null;
  seller_evidence: string | null;
  seller_evidence_at: string | null;
  role_override: 'buyer' | 'seller' | null;
  creator_role: 'seller' | 'buyer';
  profile_id: string | null;
}

export interface PaymentAccount {
  id: string;
  label: string;
  account_name: string;
  account_number: string;
  bank: string;
  is_primary: boolean;
}

export async function fetchPaymentAccounts(): Promise<PaymentAccount[]> {
  const { data, error } = await supabase
    .from('payment_accounts')
    .select('*')
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) console.error('fetchPaymentAccounts failed', error);
  return (data ?? []) as PaymentAccount[];
}

export const PAYMENT_ACCOUNT = 'بنك الخرطوم — حساب رقم 1234567890';

export interface Profile {
  id: string;
  email: string;
  phone: string | null;
  display_name: string;
  bank: string | null;
  bank_account: string | null;
  is_admin?: boolean;
  created_at?: string;
}

export interface CurrentUserAdminStatus {
  userId: string;
  email: string;
  isAdmin: boolean;
  profileExists: boolean;
  error: string | null;
}

type AuthenticatedUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
};

export async function getCurrentUserAdminStatus(user: AuthenticatedUser): Promise<CurrentUserAdminStatus> {
  const email = user.email?.trim().toLowerCase() ?? '';
  let profile: Profile | null = null;

  const byId = await supabase
    .from('profiles')
    .select('id, email, phone, display_name, bank, bank_account, created_at')
    .eq('id', user.id)
    .maybeSingle();
  if (byId.error) console.error('admin profile lookup by id failed', byId.error);
  else profile = (byId.data as Profile | null) ?? null;

  if (!profile && email) {
    const byEmail = await supabase
      .from('profiles')
      .select('id, email, phone, display_name, bank, bank_account, created_at')
      .eq('email', email)
      .maybeSingle();
    if (byEmail.error) console.error('admin profile lookup by email failed', byEmail.error);
    else profile = (byEmail.data as Profile | null) ?? null;
  }

  if (!profile) {
    const metadata = user.user_metadata ?? {};
    const displayName = typeof metadata.display_name === 'string' && metadata.display_name.trim()
      ? metadata.display_name
      : 'مستخدم جديد';
    const phone = typeof metadata.phone === 'string' ? metadata.phone : '';
    if (!email) {
      console.error('admin profile sync skipped: authenticated user has no email', { userId: user.id });
      return { userId: user.id, email, isAdmin: false, profileExists: false, error: 'لا يوجد بريد مرتبط بحساب Auth.' };
    }
    try {
      profile = await syncProfileForTesting({ email, phone, name: displayName });
    } catch (syncError) {
      console.error('admin profile sync failed', { userId: user.id, email, syncError });
      return { userId: user.id, email, isAdmin: false, profileExists: false, error: 'تعذّر إنشاء ملف الحساب في profiles.' };
    }
  }

  const { data, error } = await supabase.rpc('current_user_is_admin_by_identity', { p_user_id: user.id });
  if (error) {
    console.error('admin identity check failed', { userId: user.id, email, error });
    return { userId: user.id, email, isAdmin: false, profileExists: true, error: 'تعذّر قراءة صلاحية المدير من قاعدة البيانات.' };
  }

  return { userId: user.id, email, isAdmin: data === true, profileExists: true, error: null };
}

export async function isCurrentUserAdmin(): Promise<boolean> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) {
    if (error) console.error('admin session lookup failed', error);
    return false;
  }
  return (await getCurrentUserAdminStatus(data.session.user)).isAdmin;
}

export interface BankAccount {
  id: string;
  profile_id: string;
  bank: string;
  account_number: string;
  account_name: string;
  is_primary: boolean;
  created_at: string;
}

export async function fetchBankAccounts(profileId: string): Promise<BankAccount[]> {
  const { data: accountsData, error: accountsError } = await supabase
    .from('bank_accounts')
    .select('*')
    .eq('profile_id', profileId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });
  if (accountsError) console.error('fetchBankAccounts failed', accountsError);
  if (accountsData && accountsData.length > 0) return accountsData as BankAccount[];
  // Legacy fallback: profiles created before multi-account support may only
  // carry bank/bank_account columns directly.
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, display_name, bank, bank_account')
    .eq('id', profileId)
    .maybeSingle();
  if (profile && profile.bank && profile.bank_account) {
    return [{
      id: `legacy-${profile.id}`,
      profile_id: profile.id,
      bank: profile.bank,
      account_number: profile.bank_account,
      account_name: profile.display_name,
      is_primary: true,
      created_at: '',
    }];
  }
  return [];
}

export async function addBankAccount(input: {
  profile_id: string;
  account_name: string;
  bank: string;
  account_number: string;
  is_primary: boolean;
}): Promise<BankAccount> {
  if (input.is_primary) {
    await supabase
      .from('bank_accounts')
      .update({ is_primary: false })
      .eq('profile_id', input.profile_id);
  }
  const { data, error } = await supabase
    .from('bank_accounts')
    .insert(input)
    .select()
    .single();
  if (error) throw new Error('تعذّر حفظ الحساب البنكي. حاول مرة أخرى.');
  return data as BankAccount;
}

export async function setPrimaryBankAccount(profileId: string, accountId: string): Promise<void> {
  await supabase
    .from('bank_accounts')
    .update({ is_primary: false })
    .eq('profile_id', profileId);
  const { error } = await supabase
    .from('bank_accounts')
    .update({ is_primary: true })
    .eq('id', accountId);
  if (error) throw new Error('تعذّر تحديث الحساب الافتراضي. حاول مرة أخرى.');
}

export async function deleteBankAccount(accountId: string): Promise<void> {
  const { error } = await supabase.from('bank_accounts').delete().eq('id', accountId);
  if (error) throw new Error('تعذّر حذف الحساب. حاول مرة أخرى.');
}

export function primaryBankAccount(accounts: BankAccount[]): BankAccount | null {
  if (accounts.length === 0) return null;
  return accounts.find((a) => a.is_primary) ?? accounts[0];
}

const SESSION_KEY = 'dhamin_session';

function cleanEmail(email: string): string {
  return email.trim().toLowerCase();
}

function authErrorMessage(error: { message?: string }, fallback: string): string {
  const message = error.message?.trim() ?? '';
  if (message.includes('البريد') || message.includes('الحساب') || message.includes('رمز') || message.includes('الرقم')) {
    return message;
  }
  return fallback;
}

function validEmail(email: string): string {
  const clean = cleanEmail(email);
  if (!clean || !/^\S+@\S+\.\S+$/.test(clean)) throw new Error('أدخل بريداً إلكترونياً صحيحاً.');
  return clean;
}

async function findProfileByIdentifier(identifier: string): Promise<Profile | null> {
  const email = validEmail(identifier);
  const result = await supabase
    .from('profiles')
    .select('id, email, phone, display_name, bank, bank_account, created_at')
    .eq('email', email)
    .maybeSingle();
  if (result.error) {
    console.error('profile auth lookup failed', result.error);
    throw new Error('تعذّر العثور على الحساب. حاول مرة أخرى.');
  }
  return (result.data as Profile | null) ?? null;
}

export async function signInWithPassword(identifier: string, password: string, remember = true): Promise<{ profile: Profile; returning: boolean }> {
  const email = validEmail(identifier);
  if (!password) throw new Error('أدخل كلمة السر.');
  let knownProfile: Profile | null = null;
  try {
    knownProfile = await findProfileByIdentifier(email);
  } catch (lookupError) {
    console.error('profile auth lookup failed', lookupError);
  }
  // The password check against Supabase Auth is authoritative; a missing
  // profile row (e.g. from a failed sign-up save) is repaired after login.
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error('password sign-in failed', error);
    if (!knownProfile) throw new Error('لا يوجد حساب بهذا البريد. أنشئ حساباً جديداً أولاً.');
    if (error.message.toLowerCase().includes('email not confirmed') && !ENABLE_AUTH_VERIFICATION) {
      persist(knownProfile, remember);
      return { profile: knownProfile, returning: true };
    }
    throw new Error(error.message.toLowerCase().includes('email not confirmed')
      ? 'يرجى تأكيد بريدك الإلكتروني أولاً.'
      : 'بيانات الدخول غير صحيحة. تحقق منها وحاول مرة أخرى.');
  }
  if (!data.user) throw new Error('تعذّر تسجيل الدخول. حاول مرة أخرى.');
  let profile = knownProfile;
  if (!profile) {
    const meta = (data.user.user_metadata ?? {}) as { display_name?: unknown; phone?: unknown };
    const name = typeof meta.display_name === 'string' && meta.display_name.trim() ? meta.display_name : 'مستخدم جديد';
    const phone = typeof meta.phone === 'string' ? meta.phone : '';
    profile = ENABLE_AUTH_VERIFICATION
      ? await syncProfileAfterOtp({ email, phone, name, createProfile: true })
      : await syncProfileForTesting({ email, phone, name });
  }
  persist(profile, remember);
  return { profile, returning: true };
}

export async function sendEmailOtp(email: string, shouldCreateUser: boolean): Promise<void> {
  const clean = validEmail(email);
  const { error } = await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser } });
  if (error) {
    console.error('email OTP request failed', error);
    throw new Error(authErrorMessage(error, 'تعذّر إرسال رمز التحقق. حاول مرة أخرى.'));
  }
}

export async function signUpWithPassword(input: {
  email: string;
  password: string;
  phone?: string;
  name: string;
}): Promise<void> {
  const email = validEmail(input.email);
  const name = input.name.replace(/\s+/g, ' ').trim();
  const phone = normalizePhone(input.phone);
  if (!name) throw new Error('يرجى إدخال اسمك الكامل.');
  if (input.password.length < 6) throw new Error('اختر كلمة سر من 6 أحرف أو أرقام على الأقل.');
  const { error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { display_name: name, phone } },
  });
  if (error) {
    console.error('password sign-up failed', error);
    throw new Error(error.message.toLowerCase().includes('already registered')
      ? 'هذا البريد مسجل مسبقاً. استخدم تسجيل الدخول.'
      : isWeakPasswordError(error)
        ? 'كلمة السر ضعيفة وسهلة التخمين. اختر كلمة سر أقوى: 8 أحرف على الأقل مع أرقام وحروف كبيرة وصغيرة.'
        : authErrorMessage(error, 'تعذّر إنشاء الحساب. حاول مرة أخرى.'));
  }
  if (ENABLE_AUTH_VERIFICATION) await sendEmailOtp(email, false);
}

export async function syncProfileForTesting(input: {
  email: string;
  phone?: string;
  name: string;
}): Promise<Profile> {
  const email = validEmail(input.email);
  const phone = normalizePhone(input.phone) || null;
  const name = input.name.replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('يرجى إدخال اسمك الكامل.');

  const select = 'id, email, phone, display_name, bank, bank_account, created_at';
  const existing = await supabase.from('profiles').select(select).eq('email', email).maybeSingle();
  if (existing.error) {
    console.error('testing profile lookup failed', existing.error);
    throw new Error('تعذّر حفظ بيانات الحساب. حاول مرة أخرى.');
  }

  const result = existing.data
    ? await supabase.from('profiles').update({ display_name: name, phone }).eq('id', existing.data.id).select(select).maybeSingle()
    : await supabase.from('profiles').insert({ email, phone, display_name: name }).select(select).maybeSingle();
  if (result.error || !result.data) {
    console.error('testing profile sync failed', result.error);
    throw new Error('تعذّر حفظ بيانات الحساب. حاول مرة أخرى.');
  }
  const profile = result.data as Profile;
  persist(profile, true);
  return profile;
}

// Supabase rejects passwords found in breach lists with code "weak_password";
// surface that as a clear Arabic message instead of the generic fallback.
function isWeakPasswordError(error: { code?: string; message?: string }): boolean {
  if (error.code === 'weak_password') return true;
  return /weak[\s_-]?password|easy to guess/i.test(error.message ?? '');
}

export async function verifyEmailOtp(email: string, token: string): Promise<void> {
  const clean = validEmail(email);
  const cleanToken = token.trim();
  if (!/^\d{6}$/.test(cleanToken)) throw new Error('أدخل رمز التحقق المكوّن من 6 أرقام.');
  // Activation codes from sign-up confirmations verify as "signup"; codes
  // from a sign-in OTP email verify as "email". Try both so either email
  // the user received works.
  const { data, error } = await supabase.auth.verifyOtp({ email: clean, token: cleanToken, type: 'signup' })
    .then((r) => (r.error ? supabase.auth.verifyOtp({ email: clean, token: cleanToken, type: 'email' }) : r));
  if (error) {
    console.error('email OTP verification failed', error);
    throw new Error(authErrorMessage(error, 'رمز التحقق غير صحيح أو انتهت صلاحيته.'));
  }
  if (!data.user) throw new Error('تعذّر تأكيد الحساب. أعد إرسال الرمز وحاول مرة أخرى.');
}

export async function sendPasswordResetOtp(email: string): Promise<void> {
  const clean = validEmail(email);
  const { error } = await supabase.auth.resetPasswordForEmail(clean);
  if (error) {
    console.error('password reset request failed', error);
    throw new Error(authErrorMessage(error, 'تعذّر إرسال رمز استعادة كلمة السر. حاول مرة أخرى.'));
  }
}

export async function verifyPasswordResetOtp(email: string, token: string, password: string): Promise<void> {
  const clean = validEmail(email);
  if (!/^\d{6}$/.test(token.trim())) throw new Error('أدخل رمز التحقق المكوّن من 6 أرقام.');
  if (password.length < 6) throw new Error('اختر كلمة سر من 6 أحرف أو أرقام على الأقل.');
  const { data, error } = await supabase.auth.verifyOtp({ email: clean, token: token.trim(), type: 'recovery' });
  if (error || !data.session) {
    console.error('password reset OTP verification failed', error);
    throw new Error('رمز الاستعادة غير صحيح أو انتهت صلاحيته.');
  }
  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) {
    console.error('password reset update failed', updateError);
    throw new Error('تعذّر تحديث كلمة السر. حاول مرة أخرى.');
  }
  await supabase.auth.signOut();
}

export async function syncProfileAfterOtp(input: {
  email: string;
  phone: string;
  name: string;
  createProfile: boolean;
}): Promise<Profile> {
  const cleanEmailValue = cleanEmail(input.email);
  const cleanPhone = normalizePhone(input.phone);
  const cleanName = input.name.replace(/\s+/g, ' ').trim();
  const { data, error } = await supabase.rpc('auth_sync_profile', {
    p_email: cleanEmailValue,
    p_phone: cleanPhone,
    p_display_name: cleanName,
    p_create_profile: input.createProfile,
  });
  if (error) {
    console.error('auth_sync_profile failed', error);
    throw new Error(authErrorMessage(error, 'تعذّر حفظ بيانات الحساب. حاول مرة أخرى.'));
  }
  const rows = (data ?? []) as Profile[];
  if (!rows[0]) throw new Error('تعذّر حفظ بيانات الحساب. حاول مرة أخرى.');
  const profile = rows[0];
  persist(profile, true);
  return profile;
}

// Server-side profile save (display name + bank details). Passwords are
// never writable from the client, so this goes through a narrow RPC.
export async function updateProfileDetails(p: {
  id: string;
  display_name: string;
  bank: string | null;
  bank_account: string | null;
}): Promise<Profile> {
  const { data, error } = await supabase.rpc('auth_update_profile', {
    p_id: p.id,
    p_display_name: p.display_name,
    p_bank: p.bank,
    p_bank_account: p.bank_account,
  });
  if (error) {
    console.error('auth_update_profile failed', error);
    throw new Error(rpcMessage(error, 'تعذّر تحديث الملف الشخصي. حاول مرة أخرى.'));
  }
  const rows = (data ?? []) as Profile[];
  if (!rows[0]) throw new Error('تعذّر تحديث الملف الشخصي. حاول مرة أخرى.');
  return rows[0];
}

// The functions raise clear Arabic messages for every expected case; only
// unexpected failures fall back to the generic default.
function rpcMessage(err: { message?: string }, fallback: string): string {
  const msg = err?.message ?? '';
  if (/ـ$|انتهى|يرجى|اختر|أدخل|لا يوجد|مسجل|غير صحيحة|تعذّر/.test(msg)) return msg;
  return fallback;
}

export function persistSession(p: Profile) {
  persist(p, true);
}

// The session lives in localStorage when the user chose "remember me", and in
// sessionStorage (cleared when the browser closes) otherwise.
export function currentSession(): Profile | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Profile;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

function persist(p: Profile, remember: boolean) {
  try {
    if (remember) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(p));
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(p));
      localStorage.removeItem(SESSION_KEY);
    }
  } catch { /* ignore */ }
}

export function normalizePhone(p: string | null | undefined): string {
  if (!p) return '';
  const ascii = p
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰۱۲۳۴۵۶۷۸۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return '';
  const withoutInternationalPrefix = digits.startsWith('00') ? digits.slice(2) : digits;
  if (withoutInternationalPrefix.startsWith('249')) return `0${withoutInternationalPrefix.slice(3)}`;
  if (withoutInternationalPrefix.startsWith('0')) return withoutInternationalPrefix;
  if (withoutInternationalPrefix.length === 9) return `0${withoutInternationalPrefix}`;
  return withoutInternationalPrefix;
}

// Possible stored spellings of the same number, so a transaction saved as
// "0912345678" still matches a profile logged in as "+249912345678".
export function phoneVariants(p: string | null | undefined): string[] {
  const norm = normalizePhone(p);
  if (!norm) return [];
  const set = new Set<string>([norm]);
  if (norm.startsWith('0')) {
    set.add('+249' + norm.slice(1));
    set.add('249' + norm.slice(1));
    // A number stored without its leading zero (e.g. "118485694") must still
    // match "0118485694" typed at login.
    set.add(norm.slice(1));
  } else if (!norm.startsWith('+249') && !norm.startsWith('249')) {
    set.add('0' + norm);
    set.add('+249' + norm);
  }
  if (norm.startsWith('+249')) set.add('0' + norm.slice(4));
  if (norm.startsWith('249')) set.add('0' + norm.slice(3));
  return [...set];
}

// Eastern Arabic-Indic / Persian digits -> English (0-9). Used by every
// numeric input so the UI and stored values always carry English numerals.
export function toEnglishDigits(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

// Look up a transaction by its 6-digit number (accepts #, spaces, Arabic digits).
export async function findGuaranteeByTxNumber(raw: string): Promise<Guarantee | null> {
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (!digits) return null;
  const { data, error } = await supabase
    .from('guarantees')
    .select('*')
    .eq('tx_number', digits)
    .maybeSingle();
  if (error) console.error('findGuaranteeByTxNumber failed', error);
  return (data as Guarantee) ?? null;
}

export function detectRole(g: Guarantee, phone: string | null | undefined): ViewerRole | null {
  const clean = normalizePhone(phone);
  if (!clean) return null;
  if (normalizePhone(g.seller_phone) === clean) return 'seller';
  if (normalizePhone(g.buyer_phone) === clean) return 'buyer';
  return null;
}
