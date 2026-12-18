import { createClient } from '@supabase/supabase-js';

// Fallbacks keep the preview alive when Vite starts before .env is picked up;
// these are the public URL and anon key, safe to ship to the browser.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? 'https://uixdgdchxckarvftplcc.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVpeGRnZGNoeGNrYXJ2ZnRwbGNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1ODg2NTcsImV4cCI6MjExMzE2NDY1N30.gS0CyMPKxZmIzgD_YTkLXBHSznOfQ4VOa_jIYe6WfC8';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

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

export const ADMIN_PASSWORD = '4466';

export interface Profile {
  id: string;
  phone: string;
  display_name: string;
  bank: string | null;
  bank_account: string | null;
  created_at?: string;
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

// Trimmed text identical on both sides of every comparison, so whitespace
// can never cause a false "wrong password".
function cleanInput(v: string): string {
  return v.trim();
}

export async function signInWithPhone(phone: string, password: string): Promise<{ profile: Profile; returning: boolean }> {
  const clean = normalizePhone(phone);
  if (!clean) throw new Error('يرجى إدخال رقم الهاتف.');
  const cleanPass = cleanInput(password);
  if (!cleanPass) throw new Error('يرجى إدخال كلمة السر.');
  const { data, error } = await supabase.rpc('auth_sign_in', { p_phone: clean, p_password: cleanPass });
  if (error) {
    console.error('auth_sign_in failed', error);
    throw new Error(rpcMessage(error, 'تعذّر تسجيل الدخول. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.'));
  }
  const rows = (data ?? []) as Profile[];
  if (!rows[0]) throw new Error('لا يوجد حساب بهذا الرقم. أنشئ حساباً جديداً من تبويب «حساب جديد».');
  const profile = rows[0];
  persist(profile);
  return { profile, returning: true };
}

export async function signUpWithPhone(phone: string, name: string, password: string): Promise<{ profile: Profile; returning: boolean }> {
  const clean = normalizePhone(phone);
  if (!clean) throw new Error('يرجى إدخال رقم الهاتف.');
  const cleanName = name.replace(/\s+/g, ' ').trim();
  if (!cleanName) throw new Error('يرجى إدخال اسمك الكامل.');
  const cleanPass = cleanInput(password);
  if (cleanPass.length < 4) throw new Error('اختر كلمة سر من 4 أحرف على الأقل لحماية حسابك.');
  const { data, error } = await supabase.rpc('auth_sign_up', {
    p_phone: clean,
    p_display_name: cleanName,
    p_password: cleanPass,
  });
  if (error) {
    console.error('auth_sign_up failed', error);
    throw new Error(rpcMessage(error, 'تعذّر إنشاء الحساب. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم.'));
  }
  const rows = (data ?? []) as Profile[];
  if (!rows[0]) throw new Error('تعذّر إنشاء الحساب. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم.');
  const profile = rows[0];
  persist(profile);
  return { profile, returning: false };
}

// Register a buyer right after they confirm payment, with all fields
// mandatory (name, phone, password, bank). Logs the buyer in immediately by
// persisting the session so they land in the deal tracker.
export async function registerBuyerAfterPayment(input: {
  phone: string;
  name: string;
  password: string;
  bank: string;
  bankAccount: string;
}): Promise<Profile> {
  const clean = normalizePhone(input.phone);
  const cleanName = input.name.replace(/\s+/g, ' ').trim();
  const cleanPass = cleanInput(input.password);
  if (!clean) throw new Error('يرجى إدخال رقم الهاتف.');
  if (!cleanName) throw new Error('يرجى إدخال الاسم الكامل.');
  if (cleanPass.length < 4) throw new Error('اختر كلمة سر من 4 أحرف على الأقل.');
  if (!input.bank) throw new Error('يرجى اختيار اسم البنك.');
  if (!/^[0-9]+$/.test(input.bankAccount.trim())) {
    throw new Error('أدخل رقم الحساب البنكي بالأرقام الإنجليزية (0-9) فقط.');
  }
  const { data, error } = await supabase.rpc('auth_register_buyer', {
    p_phone: clean,
    p_display_name: cleanName,
    p_password: cleanPass,
    p_bank: input.bank,
    p_bank_account: input.bankAccount.trim(),
  });
  if (error) {
    console.error('auth_register_buyer failed', error);
    throw new Error(rpcMessage(error, 'تعذّر إنشاء الحساب. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم.'));
  }
  const rows = (data ?? []) as Profile[];
  if (!rows[0]) throw new Error('تعذّر إنشاء الحساب. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم.');
  const profile = rows[0];
  persist(profile);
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
  persist(p);
}

export function currentSession(): Profile | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Profile;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function persist(p: Profile) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(p));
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

export function detectRole(g: Guarantee, phone: string | undefined): ViewerRole | null {
  const clean = normalizePhone(phone);
  if (!clean) return null;
  if (normalizePhone(g.seller_phone) === clean) return 'seller';
  if (normalizePhone(g.buyer_phone) === clean) return 'buyer';
  return null;
}
