import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Shield,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  X,
  User,
  Banknote,
  CalendarDays,
  Loader2,
  FileText,
  Phone,
  Copy,
  Check,
  Share2,
  ArrowLeft,
  Wallet,
  MessageCircle,
  Eye,
  EyeOff,
  ArrowRight,
  Search,
  Bell,
  ListFilter,
  Download,
  Ban,
  LogOut,
  ShoppingBag,
  Package,
  PackageCheck,
  Gavel,
  Video,
  Receipt,
  HelpCircle,
  RotateCcw,
  Handshake,
  Hash,
  Lock,
} from 'lucide-react';
import {
  supabase,
  type Guarantee,
  type GuaranteeStatus,
  type PaymentStatus,
  type DurationUnit,
  type ShippingStatus,
  type DisputeResolution,
  type ViewerRole,
  type Profile,
  type PaymentAccount,
  type BankAccount,
  PAYMENT_ACCOUNT,
  DISPUTE_EVIDENCE_HOURS,
  signInWithPassword,
  signUpWithPassword,
  sendPasswordResetOtp,
  verifyPasswordResetOtp,
  updateProfileDetails,
  findGuaranteeByTxNumber,
  toEnglishDigits,
  currentSession,
  clearSession,
  fetchPaymentAccounts,
  fetchBankAccounts,
  addBankAccount,
  setPrimaryBankAccount,
  deleteBankAccount,
  primaryBankAccount,
  detectRole,
  normalizePhone,
  phoneVariants,
  isCurrentUserAdmin,
  getCurrentUserAdminStatus,
  syncCurrentUserProfile,
  buildWhatsAppLink,
} from '@/lib/supabase';
import { formatCurrency, formatAmountInput, formatDate, formatDateTime, formatDuration, countdown } from '@/lib/format';
import AdminDashboard from '@/components/AdminDashboard';

type Route =
  | { name: 'welcome' }
  | { name: 'login' }
  | { name: 'home' }
  | { name: 'buyer'; id: string }
  | { name: 'admin' };

type AdminDebugInfo = {
  userId: string;
  isAdmin: boolean;
};

const BANKS_LIST: string[] = [
  'بنك الخرطوم',
  'بنك النيلين',
  'بنك النيل',
  'بنك فيصل',
  'البنك الإسلامي',
];

const STATUS_LABEL: Record<GuaranteeStatus, string> = {
  active: 'قيد التنفيذ',
  completed: 'مكتمل',
  disputed: 'خلاف',
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'بانتظار دفع المشتري',
  paid: 'تم تأكيد الدفع من المشتري - بانتظار التحقق / التسليم',
  verified: 'المبلغ محجوز بأمان - بانتظار إرسال السلعة',
  released: 'تم تسليم الأموال',
  refunded: 'تم استرداد الأموال',
};

const SHIPPING_LABEL: Record<ShippingStatus, string> = {
  pending: 'بانتظار التسليم',
  shipped: 'تم التسليم',
  received: 'تم الاستلام',
};

const DISPUTE_RESOLUTION_LABEL: Record<NonNullable<DisputeResolution>, string> = {
  refund_buyer: 'استرداد كامل للمشتري',
  release_seller: 'إتمام البيع للبائع',
  conditional_return: 'المرتجع المشروط',
};

function parseRoute(): Route {
  const params = new URLSearchParams(window.location.search);
  const gId = params.get('g');
  if (gId) return { name: 'buyer', id: gId };

  const h = window.location.hash.replace(/^#/, '');
  if (h.startsWith('/g/')) {
    const id = h.slice(3);
    if (id) return { name: 'buyer', id };
  }
  if (h === '/admin') return { name: 'admin' };
  if (h === '/home') return { name: 'home' };
  if (h === '/login') return { name: 'login' };
  if (h === '/welcome') return { name: 'welcome' };
  return { name: 'welcome' };
}

function setHash(route: Route) {
  if (route.name === 'welcome') window.location.hash = '#/welcome';
  else if (route.name === 'login') window.location.hash = '#/login';
  else if (route.name === 'home') window.location.hash = '#/home';
  else if (route.name === 'admin') window.location.hash = '#/admin';
  else window.location.hash = `#/g/${route.id}`;
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute());
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminDebug, setAdminDebug] = useState<AdminDebugInfo | null>(null);
  // Admin status is checked once per logged-in user; session events that keep
  // the same user (token refresh, revalidation) must not blank the screen.
  const checkedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function applySession(session: Session | null): Promise<void> {
      const userId = session?.user?.id ?? null;
      if (userId && userId === checkedUserIdRef.current) return;

      if (!session?.user) {
        checkedUserIdRef.current = null;
        if (!cancelled) {
          setAdmin(false);
          setAdminDebug(null);
          setAuthReady(true);
        }
        return;
      }

      setAuthReady(false);
      setAdmin(null);
      const status = await getCurrentUserAdminStatus(session.user);
      if (cancelled) return;
      checkedUserIdRef.current = session.user.id;
      setAdmin(status.isAdmin);
      setAuthReady(true);
      setAdminDebug(
        !status.isAdmin && status.email === 'hashcaash@gmail.com'
          ? { userId: status.userId, isAdmin: false }
          : null,
      );
    }

    void (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) console.error('auth session lookup failed', error);
      await applySession(data.session);
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      void (async () => {
        await applySession(session);
      })();
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  async function finishAuthentication(returning: boolean): Promise<void> {
    checkedUserIdRef.current = null;
    setAdmin(null);
    setAuthReady(false);
    try { sessionStorage.setItem('dhamin_welcome_back', returning ? '1' : '0'); } catch { /* ignore */ }

    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      if (error) console.error('post-login session lookup failed', error);
      setAdmin(false);
      setAuthReady(true);
      setHash({ name: 'login' });
      return;
    }

    const status = await getCurrentUserAdminStatus(data.session.user);
    checkedUserIdRef.current = data.session.user.id;
    setAdmin(status.isAdmin);
    setAdminDebug(
      !status.isAdmin && status.email === 'hashcaash@gmail.com'
        ? { userId: status.userId, isAdmin: false }
        : null,
    );
    setAuthReady(true);
    setHash({ name: status.isAdmin ? 'admin' : 'home' });
  }

  useEffect(() => {
    if (admin === true && route.name !== 'admin') setHash({ name: 'admin' });
  }, [admin, route.name]);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, []);

  if (!authReady || (currentSession() && admin === null)) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-100">
        <Loader2 className="h-8 w-8 animate-spin text-brand" />
      </div>
    );
  }
  if (route.name === 'admin') {
    return <AdminPage onBack={() => setHash({ name: 'home' })} adminDebug={adminDebug} />;
  }
  if (route.name === 'buyer') {
    return <GuaranteeDetailPage id={route.id} onBack={() => setHash({ name: 'home' })} />;
  }
  if (route.name === 'welcome') {
    return <Welcome onStart={() => setHash({ name: 'login' })} />;
  }
  if (route.name === 'login') {
    return <LoginPage onDone={finishAuthentication} onBack={() => setHash({ name: 'welcome' })} />;
  }
  return (
    <>
      {adminDebug && <AdminDebugLine info={adminDebug} />}
      <Home onOpenBuyer={(id) => setHash({ name: 'buyer', id })} onLoggedOut={() => setHash({ name: 'login' })} />
    </>
  );
}

/* ---------------- Welcome ---------------- */

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-gradient-to-b from-gray-100 via-white to-slate-50 text-slate-900 font-sans">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="anim-scale-in relative mb-6">
          <div className="flex h-28 w-28 items-center justify-center rounded-[2rem] bg-[#F3F4F6] shadow-2xl shadow-gray-300/70 ring-1 ring-gray-200">
            <DaminLogoMark size={56} />
          </div>
        </div>

        <h1 className="anim-fade-up text-4xl font-extrabold tracking-tight sm:text-5xl" style={{ animationDelay: '0.05s' }}>الضامن</h1>
        <p className="anim-fade-up mt-3 max-w-sm text-sm leading-7 text-slate-500 sm:text-base" style={{ animationDelay: '0.1s' }}>
          وسيلة آمنة لضمان معاملات وحقوق المشترين والبائعين عبر الإنترنت
        </p>

        <div className="stagger mt-10 grid w-full max-w-sm gap-3 text-right">
          <FeatureRow icon={<User className="h-5 w-5" />} title="بين شخصين فقط" desc="أدخل اسمك واسم الطرف الآخر والمبلغ والشيء الذي تريد أن تضمنه." />
          <FeatureRow icon={<Wallet className="h-5 w-5" />} title="أموال محجوزة" desc="يدفع المشتري في حساب النظام حتى يتأكد من استلام طلبه بالشروط المتفق عليها مع البائع." />
          <FeatureRow icon={<Share2 className="h-5 w-5" />} title="شارك برابط واحد" desc="أرسل رابطاً للبائع بأنك أكدت الدفع لإثبات الجدية." />
          <FeatureRow icon={<Package className="h-5 w-5" />} title="دور واضح للبائع" desc="تُحجز أموال المشتري حتى تُبنى الثقة ويرسل البائع المنتج." />
          <FeatureRow icon={<Clock className="h-5 w-5" />} title="وقت وشروط متفق عليها" desc="العملية بينكما مرتبطة بوقت وشروط متفق عليهما من الطرفين؛ عند انتهاء الوقت أو الإخلال بالشروط تُلغى العملية وتدخل مسار النزاع." />
        </div>

        <button
          onClick={onStart}
          className="anim-fade-up mt-10 inline-flex items-center gap-2 rounded-xl bg-brand px-8 py-3.5 text-base font-bold text-white shadow-lg shadow-gray-200/70 transition hover:bg-brand-dark hover:shadow-lg hover:shadow-gray-300/60 active:scale-95"
          style={{ animationDelay: '0.25s' }}
        >
          ابدأ الآن
          <ArrowRight className="h-5 w-5" />
        </button>
      </main>
      <SupportFooter />
    </div>
  );
}

function FeatureRow({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3.5 shadow-sm backdrop-blur-sm transition hover:border-gray-200 hover:shadow">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-brand">{icon}</div>
      <div>
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">{desc}</p>
      </div>
    </div>
  );
}

/* ---------------- Login page ---------------- */

interface DaminLogoMarkProps {
  size?: number;
  className?: string;
}

function DaminLogoMark({ size = 64, className = '' }: DaminLogoMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 64"
      width={size * 1.875}
      height={size}
      className={className}
      role="img"
      aria-label="الضامن"
    >
      <line x1="28" y1="32" x2="44" y2="32" stroke="#C7CCD1" strokeWidth="4" strokeLinecap="round" />
      <line x1="76" y1="32" x2="92" y2="32" stroke="#C7CCD1" strokeWidth="4" strokeLinecap="round" />
      <circle cx="20" cy="32" r="9" fill="#5DB2E8" />
      <circle cx="100" cy="32" r="9" fill="#5DB2E8" />
      <circle cx="60" cy="32" r="18" fill="#18B88A" />
      <path
        d="M55.5 30.5V27.5C55.5 25.0147 57.5147 23 60 23C62.4853 23 64.5 25.0147 64.5 27.5V30.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect x="53.5" y="30.5" width="13" height="10.5" rx="2.5" fill="#FFFFFF" />
      <circle cx="60" cy="35.5" r="1.4" fill="#18B88A" />
    </svg>
  );
}

// Subtle fintech grid texture for the page background.
function FintechGridBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 opacity-[0.35]"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(229,231,235,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(229,231,235,0.6) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
        maskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
        WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
      }}
      aria-hidden
    />
  );
}

// Password input with its own show/hide toggle; each instance keeps its
// visibility state independently.
function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        dir="ltr"
        autoComplete={autoComplete}
        className={`${loginInputCls} pl-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        aria-pressed={visible}
        className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-gray-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
      >
        {visible ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
      </button>
    </div>
  );
}

// Score a password for the live strength meter: length plus character variety.
// A password failing the 8-char mark can never reach "strong".
function passwordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: '' };
  const checks = [
    password.length >= 8,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const passed = checks.filter(Boolean).length;
  if (password.length < 8 || passed <= 1) return { score: 1, label: 'ضعيفة جداً', color: 'bg-red-500' };
  if (passed === 2) return { score: 2, label: 'ضعيفة', color: 'bg-red-400' };
  if (passed === 3) return { score: 3, label: 'متوسطة', color: 'bg-amber-500' };
  return { score: 4, label: 'قوية', color: 'bg-green-600' };
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = passwordStrength(password);
  if (!password) return null;
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" role="meter" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength.score} aria-label="قوة كلمة السر">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={`h-1.5 flex-1 rounded-full transition-colors ${step <= strength.score ? strength.color : 'bg-gray-200'}`} />
        ))}
      </div>
      <p className="mt-1 text-[11px] font-medium text-slate-500">
        قوة كلمة السر: <span className={strength.score >= 3 ? 'text-green-700' : 'text-red-600'}>{strength.label}</span>
        {strength.score < 4 && <span className="text-slate-400"> — للحماية القصوى استخدم 8 أحرف على الأقل مع أرقام وحروف كبيرة وصغيرة ورمز.</span>}
      </p>
    </div>
  );
}

function LoginPage({ onDone, onBack }: { onDone: (returning: boolean) => void | Promise<void>; onBack: () => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signupReady = Boolean(name.trim() && email.trim() && password && confirmPassword);
  const resetReady = Boolean(email.trim());

  function switchMode(nextMode: 'login' | 'register' | 'forgot') {
    setMode(nextMode);
    setVerificationSent(false);
    setOtp('');
    setErr(null);
    setNotice(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        if (!identifier.trim()) throw new Error('أدخل بريدك الإلكتروني.');
        if (!password) throw new Error('أدخل كلمة السر.');
        const result = await signInWithPassword(identifier, password, rememberMe);
        await onDone(result.returning);
        return;
      }

      if (mode === 'register') {
        if (!signupReady) throw new Error('أكمل الاسم والبريد وكلمتي السر أولاً.');
        if (password.length < 6) throw new Error('اختر كلمة سر من 6 أحرف أو أرقام على الأقل.');
        if (password !== confirmPassword) throw new Error('كلمتا السر غير متطابقتين.');
        await signUpWithPassword({ email, password, phone, name, remember: rememberMe });
        await onDone(false);
        return;
      }

      if (!resetReady) throw new Error('أدخل بريدك الإلكتروني أولاً.');
      if (!verificationSent) {
        await sendPasswordResetOtp(email);
        setVerificationSent(true);
        setNotice('أرسلنا رمز استعادة من 6 أرقام إلى بريدك الإلكتروني.');
        return;
      }
      if (!password || !confirmPassword) throw new Error('أدخل كلمة السر الجديدة وتأكيدها.');
      if (password !== confirmPassword) throw new Error('كلمتا السر غير متطابقتين.');
      await verifyPasswordResetOtp(email, otp, password);
      switchMode('login');
      setIdentifier(email);
      setPassword('');
      setConfirmPassword('');
      setNotice('تم تحديث كلمة السر. يمكنك تسجيل الدخول الآن.');
   } catch (ex) {
  const raw = ex instanceof Error ? ex.message : '';
  const msg = /invalid login credentials/i.test(raw)
    ? 'البريد الإلكتروني أو كلمة السر غير صحيحة.'
    : raw || 'تعذّر إكمال العملية. حاول مرة أخرى.';
  setErr(msg);
} finally {
      setBusy(false);
    }
  }

  const title = mode === 'forgot' ? 'استعادة كلمة السر' : mode === 'register' ? 'إنشاء حساب جديد' : 'تسجيل الدخول';
  const submitLabel = mode === 'login'
    ? 'دخول إلى حسابك'
    : mode === 'register'
      ? 'إنشاء الحساب'
      : verificationSent ? 'تحديث كلمة السر' : 'إرسال رمز الاستعادة';
  const canSubmit = mode === 'login'
    ? Boolean(identifier.trim() && password)
    : mode === 'register'
      ? signupReady
      : resetReady;

  return (
    <div dir="rtl" className="relative flex min-h-screen flex-col bg-[#F3F4F6] text-slate-900 font-sans">
      <FintechGridBackdrop />
      <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-start px-4 pb-10 pt-64 sm:px-5 sm:pt-72">
        <div className="anim-fade-up rounded-3xl border border-gray-200 bg-white p-6 shadow-xl shadow-gray-300/30 sm:p-8">
          <div className="mb-6 text-center">
            <div className="flex justify-center"><DaminLogoMark /></div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#111827]">الضامن</h1>
            <p className="mx-auto mt-2 max-w-xs whitespace-normal break-words text-sm leading-6 text-slate-500">{title}</p>
          </div>

          {mode !== 'forgot' ? (
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-gray-100 p-1">
              <button type="button" onClick={() => switchMode('login')} className={`rounded-full py-2 text-sm font-bold transition ${mode === 'login' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>تسجيل الدخول</button>
              <button type="button" onClick={() => switchMode('register')} className={`rounded-full py-2 text-sm font-bold transition ${mode === 'register' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>حساب جديد</button>
            </div>
          ) : (
            <button type="button" onClick={() => switchMode('login')} className="mb-5 text-sm font-bold text-brand underline underline-offset-2">العودة إلى تسجيل الدخول</button>
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <Field label="الاسم الكامل" icon={<User className="h-4 w-4" />}>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك كما يظهر للطرف الآخر" autoComplete="name" className={loginInputCls} />
              </Field>
            )}
            {mode === 'login' ? (
              <Field label="البريد الإلكتروني" icon={<User className="h-4 w-4" />}>
                <input type="email" value={identifier} onChange={(e) => { setIdentifier(e.target.value); setErr(null); }} placeholder="name@example.com" dir="ltr" autoComplete="username" autoFocus className={loginInputCls} />
              </Field>
            ) : (
              <Field label="البريد الإلكتروني" icon={<MessageCircle className="h-4 w-4" />}>
                <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} placeholder="name@example.com" dir="ltr" autoComplete="email" autoFocus className={loginInputCls} />
              </Field>
            )}
            {mode === 'register' && (
              <Field label="رقم الهاتف" icon={<Phone className="h-4 w-4" />}>
                <input value={phone} onChange={(e) => { setPhone(toEnglishDigits(e.target.value)); setErr(null); }} placeholder="09xxxxxxxxx" dir="ltr" inputMode="numeric" autoComplete="tel" className={loginInputCls} />
              </Field>
            )}
            {mode !== 'forgot' || verificationSent ? (
              <Field label={mode === 'forgot' ? 'كلمة السر الجديدة' : 'كلمة السر'} icon={<Lock className="h-4 w-4" />}>
                <PasswordInput value={password} onChange={setPassword} placeholder="6 أحرف أو أرقام على الأقل" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                {mode === 'register' && <PasswordStrengthMeter password={password} />}
              </Field>
            ) : null}
            {mode === 'register' && (
              <Field label="تأكيد كلمة السر" icon={<Lock className="h-4 w-4" />}>
                <PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder="أعد كتابة كلمة السر" autoComplete="new-password" />
              </Field>
            )}
            {mode === 'forgot' && verificationSent && (
              <Field label="تأكيد كلمة السر الجديدة" icon={<Lock className="h-4 w-4" />}>
                <PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder="أعد كتابة كلمة السر الجديدة" autoComplete="new-password" />
              </Field>
            )}
            {mode === 'forgot' && verificationSent && (
              <Field label="رمز التحقق" icon={<Shield className="h-4 w-4" />}>
                <input value={otp} onChange={(e) => setOtp(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))} placeholder="000000" dir="ltr" inputMode="numeric" autoComplete="one-time-code" className="h-14 w-full rounded-xl border-2 border-slate-200 bg-white px-4 text-center text-2xl font-semibold tracking-[0.5em] text-slate-900 shadow-sm outline-none transition placeholder:text-slate-300 focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10" />
              </Field>
            )}

            {mode === 'login' && (
              <label className="flex cursor-pointer items-center justify-end gap-2 text-sm text-slate-600 select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#2563EB]"
                />
                تذكرني
              </label>
            )}

            {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">{err}</p>}
            {notice && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-700">{notice}</p>}
            <button type="submit" disabled={busy || !canSubmit} className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${mode === 'login' ? 'bg-[#2563EB] shadow-blue-600/20 hover:bg-[#1D4ED8]' : 'bg-[#16A34A] shadow-green-600/20 hover:bg-green-700'}`}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowLeft className="h-5 w-5" />}
              {submitLabel}
            </button>
          </form>

          {mode === 'login' && (
            <button type="button" onClick={() => switchMode('forgot')} className="mt-4 w-full text-center text-xs font-bold text-brand underline underline-offset-2">نسيت كلمة السر؟</button>
          )}
          {mode !== 'login' && (
            <p className="mt-4 text-center text-xs leading-5 text-slate-400">
              {mode === 'forgot'
                ? 'سيتم تسجيل الخروج بعد تحديث كلمة السر.'
                : 'سيتم إنشاء الحساب وتسجيل الدخول مباشرة باستخدام البريد وكلمة السر.'}
            </p>
          )}
        </div>

        <button onClick={onBack} className="relative mx-auto mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-700"><ArrowRight className="h-4 w-4" />رجوع</button>
      </main>
      <SupportFooter />
    </div>
  );
}

/* ---------------- Home (unified transactions) ---------------- */

function Home({ onOpenBuyer, onLoggedOut }: { onOpenBuyer: (id: string) => void; onLoggedOut: () => void }) {
  const [guarantees, setGuarantees] = useState<Guarantee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [created, setCreated] = useState<Guarantee | null>(null);
  const [profile, setProfile] = useState<Profile | null>(() => currentSession());
  const [showProfile, setShowProfile] = useState(false);
  const [myAccounts, setMyAccounts] = useState<BankAccount[]>([]);
  const [welcomeBack, setWelcomeBack] = useState(false);
  const [txLookup, setTxLookup] = useState('');
  const [txLookupErr, setTxLookupErr] = useState<string | null>(null);
  const [txLookingUp, setTxLookingUp] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Welcome-back note set by the login screen when the number already existed
  useEffect(() => {
    try {
      if (sessionStorage.getItem('dhamin_welcome_back') === '1') {
        setWelcomeBack(true);
        sessionStorage.removeItem('dhamin_welcome_back');
      }
    } catch { /* ignore */ }
  }, []);

useEffect(() => {
    let cancelled = false;
    void (async () => {
      const savedProfile = currentSession();
      try {
        const syncedProfile = await syncCurrentUserProfile();
        if (cancelled) return;
        const nextProfile = syncedProfile ?? savedProfile;
        if (!nextProfile) {
          onLoggedOut();
          return;
        }
        setProfile(nextProfile);
        await load(nextProfile);
      } catch (ex) {
        if (cancelled) return;
        console.error('home profile sync failed', ex);
        if (savedProfile) {
          setProfile(savedProfile);
          await load(savedProfile);
        } else {
          setLoading(false);
          setError('تعذّر مزامنة الحساب. حاول تحديث الصفحة.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function newGuarantee() {
    if (!profile) {
      onLoggedOut();
      return;
    }
    setShowForm(true);
  }

  function goHome() {
    window.location.hash = '#/home';
  }

  function logout() {
    clearSession();
    void supabase.auth.signOut();
    onLoggedOut();
  }

  async function load(profileToLoad: Profile | null = profile) {
    if (!profileToLoad) return;
    setLoading(true);
    setError(null);
    const [createdRes, buyerRes, sellerRes, accRes] = await Promise.all([
      supabase
        .from('guarantees')
        .select('*')
        .eq('profile_id', profileToLoad.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('guarantees')
        .select('*')
        .in('buyer_phone', phoneVariants(profileToLoad.phone))
        .neq('profile_id', profileToLoad.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('guarantees')
        .select('*')
        .in('seller_phone', phoneVariants(profileToLoad.phone))
        .neq('profile_id', profileToLoad.id)
        .order('created_at', { ascending: false }),
      fetchBankAccounts(profileToLoad.id),
    ]);
    if (createdRes.error) {
      console.error('guarantees query failed', { created: createdRes.error, buyer: buyerRes.error, seller: sellerRes.error });
      setError(`تعذّر تحميل العمليات: ${createdRes.error.message}`);
    }
    const seen = new Set<string>();
    const all = [
      ...((createdRes.data ?? []) as Guarantee[]),
      ...((buyerRes.data ?? []) as Guarantee[]),
      ...((sellerRes.data ?? []) as Guarantee[]),
    ].filter((g) => {
      if (seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
    setGuarantees(all);
    setMyAccounts(accRes);
    setLoading(false);
  }

  async function handleCreate(input: {
    txType: 'sale' | 'purchase';
    counterparty_name: string;
    counterparty_phone: string;
    item_name: string;
    amount: number;
    duration_value: number | null;
    duration_unit: DurationUnit;
    notes: string;
  }) {
    if (!profile) return;
    let expiresAt: string | null = null;
    if (input.duration_value && input.duration_value > 0) {
      const ms =
        input.duration_unit === 'hours'
          ? input.duration_value * 60 * 60 * 1000
          : input.duration_value * 24 * 60 * 60 * 1000;
      expiresAt = new Date(Date.now() + ms).toISOString();
    }
    const creatorRole = input.txType === 'purchase' ? 'buyer' : 'seller';
    // duration_days is a legacy integer column: store whole days only, and
    // leave it null for hour-based durations (duration_value + unit are canonical).
    const myAccount = primaryBankAccount(myAccounts);
    // Short human-readable transaction number (6 English digits), unique per row.
    const txNumber = String(Math.floor(100000 + Math.random() * 900000));
    const insertData: Record<string, unknown> = {
      tx_number: txNumber,
      profile_id: profile.id,
      item_name: input.item_name.trim() || null,
      amount: input.amount,
      duration_days: input.duration_value !== null && input.duration_unit === 'days' ? Math.ceil(input.duration_value) : null,
      duration_value: input.duration_value ?? null,
      duration_unit: input.duration_unit,
      notes: input.notes.trim() || null,
      expires_at: expiresAt,
      status: 'active',
      payment_status: 'unpaid',
      shipping_status: 'pending',
      shipped_at: null,
      creator_role: creatorRole,
    };
    if (creatorRole === 'seller') {
      insertData.seller_name = profile.display_name;
      insertData.seller_phone = normalizePhone(profile.phone);
      insertData.seller_bank = myAccount?.bank ?? null;
      insertData.seller_bank_account = myAccount?.account_number ?? null;
      insertData.buyer_name = input.counterparty_name.trim();
      insertData.buyer_phone = normalizePhone(input.counterparty_phone) || null;
    } else {
      insertData.buyer_name = profile.display_name;
      insertData.buyer_phone = normalizePhone(profile.phone);
      insertData.buyer_bank = myAccount?.bank ?? null;
      insertData.buyer_bank_account = myAccount?.account_number ?? null;
      insertData.seller_name = input.counterparty_name.trim();
      insertData.seller_phone = normalizePhone(input.counterparty_phone) || null;
    }
    const { data, error: err } = await supabase
      .from('guarantees')
      .insert(insertData)
      .select()
      .single();
    if (err) throw err;
    setGuarantees((prev) => [data as Guarantee, ...prev]);
    setShowForm(false);
    setCreated(data as Guarantee);
  }

  const filteredGuarantees = guarantees;
  const previewGuarantee = filteredGuarantees.find((g) => g.status === 'active' && !g.cancelled_by) ?? filteredGuarantees[0] ?? null;
  const previewProgress = previewGuarantee
    ? previewGuarantee.shipping_status === 'received'
      ? 100
      : previewGuarantee.shipping_status === 'shipped'
        ? 70
        : previewGuarantee.payment_status === 'unpaid'
          ? 25
          : 45
    : 0;

  async function openByTxNumber(e: React.FormEvent) {
    e.preventDefault();
    setTxLookupErr(null);
    const digits = toEnglishDigits(txLookup).replace(/\D/g, '');
    if (!digits) return setTxLookupErr('أدخل رقم العملية (أرقام إنجليزية فقط).');
    setTxLookingUp(true);
    const found = await findGuaranteeByTxNumber(digits);
    setTxLookingUp(false);
    if (!found) return setTxLookupErr('لا توجد عملية بهذا الرقم. تأكد من الرقم وحاول مجدداً.');
    onOpenBuyer(found.id);
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#F3F4F6] text-slate-900 font-sans">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={goHome} className="flex items-center gap-3 text-right">
              <div className="flex h-10 w-14 items-center justify-center">
                <DaminLogoMark size={30} />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight">الضامن</h1>
                <p className="text-[11px] text-slate-500">عمليات الضمان</p>
                <p className="text-[11px] font-bold text-green-700">مرحباً، {profile?.display_name ?? 'بك'}</p>
              </div>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <WhatsAppSupportButton context="الرئيسية" compact />
            {profile && (
              <button
                onClick={() => setShowProfile(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <User className="h-4 w-4 text-brand" />
                <span className="hidden max-w-[6rem] truncate sm:inline">{profile.display_name}</span>
                {primaryBankAccount(myAccounts) ? (
                  <span className="hidden items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700 md:inline-flex">
                    <Banknote className="h-3 w-3" />
                    حساب مسجل
                  </span>
                ) : (
                  <span className="hidden items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 md:inline-flex">
                    <AlertTriangle className="h-3 w-3" />
                    لا يوجد حساب
                  </span>
                )}
              </button>
            )}
            <button
              onClick={logout}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-400 transition hover:border-gray-200 hover:bg-gray-100 hover:text-brand"
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <section className="anim-fade-up overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">معاملة واضحة بين طرفين</h2>
              {welcomeBack && profile && <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-green-700"><CheckCircle2 className="h-3.5 w-3.5" />مرحباً بعودتك، {profile.display_name}</p>}
            </div>
          </div>
          <div dir="ltr" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
            <div dir="rtl" className="flex flex-col items-center gap-2 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-100 text-green-700 ring-1 ring-green-200 sm:h-16 sm:w-16">
                <User className="h-7 w-7 sm:h-8 sm:w-8" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">المشتري</p>
                <p className="mt-0.5 text-[11px] text-slate-500">يدفع بأمان</p>
              </div>
            </div>
            <div className="flex min-w-[88px] flex-col items-center gap-2 sm:min-w-[116px]">
              <div className="flex h-20 w-20 items-center justify-center sm:h-24 sm:w-24">
                <DaminLogoMark size={48} />
              </div>
              <p dir="rtl" className="text-sm font-extrabold text-slate-900">الضامن</p>
            </div>
            <div dir="rtl" className="flex flex-col items-center gap-2 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 ring-1 ring-blue-200 sm:h-16 sm:w-16">
                <User className="h-7 w-7 sm:h-8 sm:w-8" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">البائع</p>
                <p className="mt-0.5 text-[11px] text-slate-500">يُسلّم السلعة</p>
              </div>
            </div>
          </div>
          <p className="mt-6 text-center text-sm font-medium text-slate-500">عملية ضمان آمنة ومباشرة بين المشتري والبائع</p>
        </section>

        <section className="stagger mt-5 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={newGuarantee}
            className="card-lift group flex min-h-[148px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-right shadow-sm hover:border-green-200 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-100 text-green-700">
                <Plus className="h-6 w-6" />
              </div>
              <ArrowLeft className="h-5 w-5 text-slate-300 transition group-hover:-translate-x-1 group-hover:text-green-600" />
            </div>
            <div>
              <h3 className="mt-5 text-base font-extrabold text-slate-900">إنشاء صفقة ضمان</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">ابدأ معاملة جديدة بينك وبين الطرف الآخر.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="card-lift group flex min-h-[148px] cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-right shadow-sm transition hover:border-blue-300 hover:shadow-md active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Wallet className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">{guarantees.filter((g) => g.status === 'active').length}</span>
            </div>
            <div>
              <h3 className="mt-5 text-base font-extrabold text-slate-900">متابعة الصفقات النشطة</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">راجع العمليات الجارية وخطوات التسليم.</p>
            </div>
          </button>

          <div className="card-lift min-h-[148px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <Search className="h-6 w-6" />
              </div>
              <span className="text-[11px] font-bold text-slate-400">بحث سريع</span>
            </div>
            <div>
              <h3 className="mt-5 text-base font-extrabold text-slate-900">رقم العملية والبحث</h3>
              <form onSubmit={openByTxNumber} className="mt-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"><Hash className="h-4 w-4" /></span>
                    <input
                      value={txLookup}
                      onChange={(e) => {
                        setTxLookup(e.target.value);
                        setTxLookupErr(null);
                      }}
                      placeholder="مثال: 104230"
                      inputMode="numeric"
                      dir="ltr"
                      className={`${inputCls} pr-9 text-left`}
                    />
                  </div>
                  <button type="submit" disabled={txLookingUp} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-700 disabled:opacity-60">
                    {txLookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    فتح
                  </button>
                </div>
                {txLookupErr && <p className="mt-2 rounded-lg bg-gray-100 px-3 py-2 text-xs text-red-600">{txLookupErr}</p>}
              </form>
            </div>
          </div>

          <div className="card-lift flex min-h-[148px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-gray-300 hover:shadow-md">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gray-100 text-brand">
                <Gavel className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-bold text-brand">دعم وإدارة</span>
            </div>
            <div>
              <h3 className="mt-5 text-base font-extrabold text-slate-900">النزاعات والدعم / الإدارة</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">تواصل مع الدعم عند وجود استفسار أو مشكلة.</p>
              <div className="mt-3"><WhatsAppSupportButton context="الرئيسية" full /></div>
            </div>
          </div>
        </section>

        <section id="active-deals" className="mt-8 scroll-mt-24">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[0.16em] text-slate-400">نظرة سريعة</p>
              <h2 className="mt-1 text-lg font-extrabold text-slate-900">معاملة الضمان الحالية</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">{filteredGuarantees.length} عملية مرتبطة</span>
          </div>
          {loading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-3xl border border-slate-200 bg-white text-slate-400 shadow-sm">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
          ) : error ? (
            <div className="rounded-3xl border border-gray-200 bg-white p-8 text-center text-sm text-red-600 shadow-sm">{error}</div>
          ) : previewGuarantee ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-bold text-slate-600" dir="ltr">#{previewGuarantee.tx_number ?? '—'}</span>
                    <StatusBadge status={previewGuarantee.status} />
                  </div>
                  <h3 className="mt-4 truncate text-xl font-extrabold text-slate-900">{previewGuarantee.item_name || 'عملية ضمان'}</h3>
                  <p className="mt-1 text-sm text-slate-500">{previewGuarantee.seller_name} <span className="mx-1 text-slate-300">↔</span> {previewGuarantee.buyer_name}</p>
                </div>
                <div className="flex items-center gap-2 rounded-2xl bg-green-50 px-4 py-3 text-green-700">
                  <Banknote className="h-5 w-5" />
                  <span className="text-lg font-extrabold">{formatCurrency(Number(previewGuarantee.amount))}</span>
                </div>
              </div>
              <div className="mt-7">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>تقدم العملية</span>
                  <span className="text-green-700">{previewGuarantee.shipping_status === 'received' ? 'مكتملة' : previewGuarantee.shipping_status === 'shipped' ? 'تم التسليم' : previewGuarantee.payment_status === 'unpaid' ? 'بانتظار الدفع' : 'المبلغ محجوز'}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-green-500 transition-all duration-500" style={{ width: `${previewProgress}%` }} />
                </div>
                <div className="mt-2 grid grid-cols-3 text-[11px] font-medium text-slate-400">
                  <span>إنشاء العملية</span>
                  <span className="text-center">الدفع والتسليم</span>
                  <span className="text-left">التأكيد</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenBuyer(previewGuarantee.id)}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700"
              >
                <Eye className="h-4 w-4" />
                تفاصيل العملية
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><Shield className="h-6 w-6" /></div>
              <h3 className="mt-4 text-base font-extrabold text-slate-900">لا توجد صفقة لعرضها بعد</h3>
              <p className="mt-1 text-sm text-slate-500">أنشئ صفقة ضمان لتظهر هنا في بطاقة متابعة واحدة.</p>
              <button type="button" onClick={newGuarantee} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-green-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-700">
                <Plus className="h-4 w-4" />
                إنشاء صفقة ضمان
              </button>
            </div>
          )}
        </section>
      </main>

      {showForm && profile && (
        <GuaranteeForm onClose={() => setShowForm(false)} onSubmit={handleCreate} />
      )}

      {showHistory && (
        <TransactionsHistoryModal
          guarantees={guarantees}
          onClose={() => setShowHistory(false)}
          onOpenBuyer={(id) => {
            setShowHistory(false);
            onOpenBuyer(id);
          }}
        />
      )}

      {showProfile && profile && (
        <ProfileModal
          initial={profile}
          onClose={() => setShowProfile(false)}
          onSave={async (p) => {
            const updated = await updateProfileDetails({
              id: profile.id,
              display_name: p.display_name,
              bank: p.bank,
              bank_account: p.bank_account,
            });
            setProfile(updated);
            localStorage.setItem('dhamin_session', JSON.stringify(updated));
            setShowProfile(false);
          }}
        />
      )}

      {created && (
        <ShareModal g={created} onClose={() => setCreated(null)} onOpenBuyer={() => { setCreated(null); onOpenBuyer(created.id); }} />
      )}

      <footer className="mx-auto max-w-5xl px-4 pb-6 pt-5 text-center text-xs text-slate-400 sm:px-6">
        الضامن بين شخصين — معاملة واضحة وآمنة بين الطرفين
      </footer>
    </div>
  );
}

function TransactionsHistoryModal({
  guarantees,
  onClose,
  onOpenBuyer,
}: {
  guarantees: Guarantee[];
  onClose: () => void;
  onOpenBuyer: (id: string) => void;
}) {
  type HistoryTab = 'all' | 'active' | 'completed' | 'closed';
  const [tab, setTab] = useState<HistoryTab>('all');

  const isClosed = (g: Guarantee) =>
    !!g.cancelled_by
    || g.status === 'disputed'
    || (g.status === 'active' && !!g.expires_at && new Date(g.expires_at).getTime() <= Date.now());

  const counts: Record<HistoryTab, number> = {
    all: guarantees.length,
    active: guarantees.filter((g) => g.status === 'active' && !isClosed(g)).length,
    completed: guarantees.filter((g) => g.status === 'completed' && !g.cancelled_by).length,
    closed: guarantees.filter(isClosed).length,
  };

  const tabs: { id: HistoryTab; label: string; activeCls: string }[] = [
    { id: 'all', label: 'الكل', activeCls: 'bg-slate-900 text-white' },
    { id: 'active', label: 'قيد التنفيذ', activeCls: 'bg-[#2563EB] text-white' },
    { id: 'completed', label: 'المكتملة', activeCls: 'bg-[#16A34A] text-white' },
    { id: 'closed', label: 'الملغاة', activeCls: 'bg-[#C8102E] text-white' },
  ];

  const list = guarantees
    .filter((g) => {
      if (tab === 'active') return g.status === 'active' && !isClosed(g);
      if (tab === 'completed') return g.status === 'completed' && !g.cancelled_by;
      if (tab === 'closed') return isClosed(g);
      return true;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F3F4F6]">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <ArrowRight className="h-4 w-4" />
            رجوع
          </button>
          <h1 className="text-base font-extrabold text-slate-900">سجل العمليات</h1>
          <span className="text-xs font-medium text-slate-400">{counts.all} عملية</span>
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-3 sm:px-6">
          <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  tab === t.id ? t.activeCls : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {t.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  tab === t.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {counts[t.id]}
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">لا توجد عمليات في هذه القائمة</p>
            <p className="mt-1 text-xs text-slate-500">جرّب تبويباً آخر لعرض عملياتك.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((g) => (
              <div
                key={g.id}
                onClick={() => onOpenBuyer(g.id)}
                className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md active:scale-[0.99] sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-600">#{g.tx_number ?? '—'}</span>
                      <StatusBadge status={g.status} />
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{g.creator_role === 'buyer' ? 'عملية ضمان شراء' : 'عملية ضمان بيع'}</span>
                    </div>
                    <h3 className="mt-2 truncate text-sm font-extrabold text-slate-900">{g.item_name || 'عملية ضمان'}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{g.seller_name} <span className="mx-1 text-slate-300">↔</span> {g.buyer_name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{formatDate(g.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-green-700">
                      <Banknote className="h-4 w-4" />
                      <span className="text-sm font-extrabold">{formatCurrency(Number(g.amount))}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBuyer(g.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      تفاصيل العملية
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function GuaranteeForm({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (input: {
    txType: 'sale' | 'purchase';
    counterparty_name: string;
    counterparty_phone: string;
    item_name: string;
    amount: number;
    duration_value: number | null;
    duration_unit: DurationUnit;
    notes: string;
  }) => Promise<void>;
}) {
  const [txType, setTxType] = useState<'sale' | 'purchase'>('sale');
  const isBuyer = txType === 'purchase';
  const counterpartyLabel = isBuyer ? 'البائع' : 'المشتري';
  const [counterpartyName, setCounterpartyName] = useState('');
  const [counterpartyPhone, setCounterpartyPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [amount, setAmount] = useState('');
  const [duration, setDuration] = useState('');
  const [unit, setUnit] = useState<DurationUnit>('days');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const amt = parseFloat(amount);
    const dur = duration.trim() ? parseFloat(duration) : NaN;
    if (!counterpartyName.trim()) return setErr(`يرجى إدخال اسم ${counterpartyLabel}.`);
    if (!itemName.trim()) return setErr('يرجى إدخال اسم الشيء المضمون (مثلاً: شنطة).');
    if (isNaN(amt) || amt <= 0) return setErr('يرجى إدخال مبلغ ضمان صحيح.');
    if (!isNaN(dur) && dur <= 0) return setErr('يرجى إدخال مدة صحيحة أو تركها فارغة.');
    setSubmitting(true);
    try {
      await onSubmit({
        txType,
        counterparty_name: counterpartyName,
        counterparty_phone: counterpartyPhone,
        item_name: itemName,
        amount: amt,
        duration_value: !isNaN(dur) ? dur : null,
        duration_unit: unit,
        notes,
      });
    } catch (ex) {
      setErr(ex instanceof Error && ex.message ? `حدث خطأ أثناء الحفظ: ${ex.message}` : 'حدث خطأ أثناء الحفظ. حاول مرة أخرى.');
      setSubmitting(false);
    }
  }

  // Clear any shown error as soon as the user corrects a field.
  function clearErr() {
    setErr((prev) => (prev ? null : prev));
  }

  return (
    <Overlay onClose={onClose}>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-brand">
          <Shield className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-bold">عملية ضمان جديدة</h2>
      </div>

      {/* Transaction type chooser — replaces the old buyer/seller pages */}
      <div className="mb-4">
        <span className="mb-1.5 block text-xs font-medium text-slate-600">نوع العملية</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTxType('sale')}
            className={`flex flex-col items-center gap-1 rounded-xl border-2 p-3 transition ${
              txType === 'sale'
                ? 'border-brand bg-gray-100 text-brand'
                : 'border-slate-200 bg-white text-slate-500 hover:border-gray-200'
            }`}
          >
            <User className="h-5 w-5" />
            <span className="text-sm font-bold">عملية ضمان بيع</span>
            <span className="text-[10px] leading-4">أنت البائع وتستلم الأموال</span>
          </button>
          <button
            type="button"
            onClick={() => setTxType('purchase')}
            className={`flex flex-col items-center gap-1 rounded-xl border-2 p-3 transition ${
              txType === 'purchase'
                ? 'border-brand bg-gray-100 text-brand'
                : 'border-slate-200 bg-white text-slate-500 hover:border-gray-200'
            }`}
          >
            <ShoppingBag className="h-5 w-5" />
            <span className="text-sm font-bold">عملية ضمان شراء</span>
            <span className="text-[10px] leading-4">أنت المشتري وتدفع الأموال</span>
          </button>
        </div>
      </div>

      <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
        {isBuyer
          ? `أدخل تفاصيل البائع والشيء المضمون والمبلغ. يمكنك إرسال العملية للبائع ليتابع حالتها.`
          : `أدخل تفاصيل المشتري والشيء المضمون والمبلغ. بعد استلام المشتري للشيء وتأكيده، ستُحوَّل أموال الضمان إلى حسابك البنكي المسجّل في ملفك الشخصي.`}
      </p>
      <form onSubmit={submit} className="space-y-4">
        <Field label={`اسم ${counterpartyLabel}`} icon={<User className="h-4 w-4" />}>
          <input value={counterpartyName} onChange={(e) => { setCounterpartyName(e.target.value); clearErr(); }} placeholder={`اسم ${counterpartyLabel}`} className={inputCls} />
        </Field>
        <Field label={`رقم هاتف ${counterpartyLabel} (اختياري)`} icon={<Phone className="h-4 w-4" />}>
          <input value={counterpartyPhone} onChange={(e) => setCounterpartyPhone(toEnglishDigits(e.target.value))} placeholder="09xxxxxxxxx" className={inputCls} dir="ltr" />
        </Field>
        <Field label="اسم الشيء المضمون" icon={<FileText className="h-4 w-4" />}>
          <input value={itemName} onChange={(e) => { setItemName(e.target.value); clearErr(); }} placeholder="مثلاً: شنطة، هاتف، سيارة..." className={inputCls} />
        </Field>
        <Field label="المبلغ المتفق عليه" icon={<Banknote className="h-4 w-4" />}>
          <input
            value={formatAmountInput(amount)}
            onChange={(e) => { setAmount(toEnglishDigits(e.target.value).replace(/[^0-9.]/g, '')); clearErr(); }}
            placeholder="0.00"
            inputMode="decimal"
            className={inputCls}
            dir="ltr"
          />
        </Field>
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span className="text-slate-400"><CalendarDays className="h-4 w-4" /></span>
            المدة (اختياري)
          </span>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={duration}
              onChange={(e) => { setDuration(toEnglishDigits(e.target.value)); clearErr(); }}
              placeholder="مثال: 7"
              className={`${inputCls} flex-1`}
              dir="ltr"
            />
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['hours', 'days'] as DurationUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    unit === u ? 'bg-white text-brand shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {u === 'hours' ? 'ساعات' : 'أيام'}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-400">اتركها فارغة إذا لم تكن هناك مدة محددة.</p>
        </div>
        <Field label="ملاحظات (اختياري)" icon={<FileText className="h-4 w-4" />}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="تفاصيل البضاعة أو الشروط..." className={`${inputCls} resize-none`} />
        </Field>

        {err && <p dir="rtl" role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-right text-sm leading-6 text-red-700">{err}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
            إلغاء
          </button>
          <button type="submit" disabled={submitting} className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-dark disabled:opacity-60">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
            إنشاء عملية الضمان
          </button>
        </div>
      </form>
    </Overlay>
  );
}

function ProfileModal({
  initial,
  onClose,
  onSave,
}: {
  initial: Profile;
  onClose: () => void;
  onSave: (p: Profile) => void | Promise<void>;
}) {
  const [name, setName] = useState(initial.display_name);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newBank, setNewBank] = useState('');
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const list = await fetchBankAccounts(initial.id);
      setAccounts(list);
      setLoadingAccounts(false);
    })();
  }, [initial.id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr('يرجى إدخال اسمك.');
    setSaving(true);
    try {
      await onSave({ ...initial, display_name: name.trim() });
    } catch {
      setErr('تعذّر حفظ التعديلات. حاول مرة أخرى.');
    }
    setSaving(false);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!newBank.trim()) return setErr('يرجى اختيار البنك.');
    if (!newAccountNumber.trim()) return setErr('يرجى إدخال رقم الحساب.');
    setAdding(true);
    try {
      const created = await addBankAccount({
        profile_id: initial.id,
        account_name: name.trim() || initial.display_name,
        bank: newBank.trim(),
        account_number: newAccountNumber.trim(),
        is_primary: accounts.length === 0,
      });
      setAccounts((prev) => [...prev, created]);
      setNewBank('');
      setNewAccountNumber('');
      setShowAdd(false);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'تعذّر حفظ الحساب. حاول مرة أخرى.');
    }
    setAdding(false);
  }

  async function makePrimary(id: string) {
    setErr(null);
    setBusyId(id);
    try {
      await setPrimaryBankAccount(initial.id, id);
      setAccounts((prev) => prev.map((a) => ({ ...a, is_primary: a.id === id })));
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'تعذّر تحديث الحساب الافتراضي.');
    }
    setBusyId(null);
  }

  async function remove(id: string) {
    setErr(null);
    setBusyId(id);
    try {
      await deleteBankAccount(id);
      setAccounts((prev) => {
        const next = prev.filter((a) => a.id !== id);
        if (prev.find((a) => a.id === id)?.is_primary && next.length > 0 && !next.some((a) => a.is_primary)) {
          setPrimaryBankAccount(initial.id, next[0].id)
            .then(() => setAccounts((cur) => cur.map((a) => ({ ...a, is_primary: a.id === next[0].id }))))
            .catch(() => undefined);
        }
        return next;
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'تعذّر حذف الحساب.');
    }
    setBusyId(null);
  }

  return (
    <Overlay onClose={onClose}>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-brand">
          <User className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-bold">ملفك الشخصي</h2>
      </div>

      <form onSubmit={save} className="space-y-4">
        <Field label="اسمك" icon={<User className="h-4 w-4" />}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك" className={inputCls} />
        </Field>
        <Field label="رقم هاتفك" icon={<Phone className="h-4 w-4" />}>
          <input value={initial.phone ?? ''} disabled dir="ltr" className={`${inputCls} bg-slate-100 text-slate-500`} />
        </Field>
      </form>

      {/* Bank accounts manager — the only place accounts are managed */}
      <div className="mt-5 rounded-xl border-2 border-gray-200 bg-gray-100/40 p-4">
        <div className="mb-1 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-bold text-brand-dark">
            <Banknote className="h-4 w-4" />
            حساباتك البنكية
          </p>
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-brand-dark"
          >
            {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showAdd ? 'إلغاء' : 'إضافة حساب'}
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          سجّل حساباتك مرة واحدة هنا. الحساب الافتراضي يُستخدم تلقائياً في كل عملية جديدة، ولن تُطلب بياناته داخل العمليات مطلقاً.
        </p>

        {loadingAccounts ? (
          <div className="flex justify-center py-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : accounts.length === 0 && !showAdd ? (
          <div className="rounded-lg border border-dashed border-gray-300 bg-white p-4 text-center">
            <p className="text-sm font-semibold text-slate-700">لا يوجد حساب بنكي مسجل</p>
            <p className="mt-1 text-xs text-slate-500">
              أضف حسابك الآن ليتم تحويل أموالك إليه بعد اكتمال عملياتك، ولتتمكن من استرداد أموالك عند الإلغاء.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {accounts.map((a) => (
              <div
                key={a.id}
                className={`rounded-lg border bg-white p-3 ${a.is_primary ? 'border-gray-300' : 'border-slate-200'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-slate-800">{a.bank}</p>
                      {a.is_primary && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
                          <Check className="h-2.5 w-2.5" />
                          الافتراضي
                        </span>
                      )}
                    </div>
                    <p dir="ltr" className="mt-0.5 truncate text-xs text-slate-500">{a.account_number}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">باسم: {a.account_name}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!a.is_primary && (
                      <button
                        type="button"
                        onClick={() => makePrimary(a.id)}
                        disabled={busyId === a.id}
                        className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-medium text-slate-600 transition hover:border-gray-300 hover:bg-gray-100 hover:text-brand disabled:opacity-50"
                      >
                        {busyId === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'تعيين افتراضي'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(a.id)}
                      disabled={busyId === a.id}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-400 transition hover:border-gray-200 hover:bg-gray-100 hover:text-brand disabled:opacity-50"
                      aria-label="حذف الحساب"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {showAdd && (
          <form onSubmit={add} className="mt-3 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
            <Field label="البنك" icon={<Banknote className="h-4 w-4" />}>
              <select value={newBank} onChange={(e) => setNewBank(e.target.value)} className={inputCls}>
                <option value="">اختر البنك</option>
                {BANKS_LIST.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
            <Field label="رقم الحساب" icon={<Banknote className="h-4 w-4" />}>
              <input
                value={newAccountNumber}
                onChange={(e) => setNewAccountNumber(e.target.value)}
                placeholder="رقم الحساب"
                dir="ltr"
                className={inputCls}
              />
            </Field>
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-700">
              <AlertTriangle className="ml-1 inline h-3.5 w-3.5" />
              يجب أن يكون الحساب باسمك الشخصي. لا نقبل حسابات تابعة لأطراف خارجية.
            </p>
            <button
              type="submit"
              disabled={adding}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:opacity-60"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              حفظ الحساب
            </button>
          </form>
        )}

        {accounts.length > 0 && (
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            الحساب الافتراضي يُستخدم لتحويل أموالك بعد استلام المشتري وتأكيده، ولإرجاع أموالك عند الإلغاء أو التعثر.
          </p>
        )}
      </div>

      {err && <p className="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-sm text-red-600">{err}</p>}

      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          إغلاق
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          حفظ الاسم
        </button>
      </div>
    </Overlay>
  );
}

function ShareModal({
  g,
  onClose,
  onOpenBuyer,
  title = 'تم إنشاء الضامن',
}: {
  g: Guarantee;
  onClose: () => void;
  onOpenBuyer: () => void;
  title?: string;
}) {
  const link = `${window.location.origin}${window.location.pathname}?g=${g.id}`;
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  function shareWhatsApp() {
    const durText = g.duration_value && g.duration_unit ? ` لمدة ${formatDuration(Number(g.duration_value), g.duration_unit)}` : '';
    const recipientName = g.creator_role === 'buyer' ? g.seller_name : g.buyer_name;
    const action = g.creator_role === 'buyer' ? 'لمطالعة عملية الضمان' : 'للدفع';
    const msg = `مرحباً ${recipientName}، هذه عملية ضمان رقم ${g.tx_number ?? ''} بقيمة ${formatCurrency(Number(g.amount))}${durText}. افتح الرابط ${action}: ${link} (أو ابحث برقم العملية ${g.tx_number ?? ''} في التطبيق)`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }

  return (
    <Overlay onClose={onClose}>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-6 w-6 text-green-600" />
          <h2 className="text-lg font-bold">{title}</h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 font-mono text-sm font-bold text-slate-600" dir="ltr">
          <Hash className="h-3.5 w-3.5" />
          {g.tx_number ?? '—'}
        </span>
      </div>

      <div className="mb-4 rounded-xl bg-gray-100 p-4 text-center">
        <p className="text-xs text-slate-500">مبلغ الضامن</p>
        <p className="text-2xl font-bold text-green-700">{formatCurrency(Number(g.amount))}</p>
        <p className="mt-1 text-xs text-slate-500">
          {g.duration_value && g.duration_unit
            ? `المدة: ${formatDuration(Number(g.duration_value), g.duration_unit)} — ${g.creator_role === 'buyer' ? 'البائع' : 'المشتري'}: ${g.creator_role === 'buyer' ? g.seller_name : g.buyer_name}`
            : `${g.creator_role === 'buyer' ? 'البائع' : 'المشتري'}: ${g.creator_role === 'buyer' ? g.seller_name : g.buyer_name}`}
        </p>
      </div>

      <p className="mb-2 text-xs font-medium text-slate-600">رابط عملية الضامن (أرسله{g.creator_role === 'buyer' ? ' للبائع' : ' للمشتري'}):</p>
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <code dir="ltr" className="flex-1 truncate text-xs text-slate-700">{link}</code>
        <button onClick={copy} className="rounded-md bg-white p-2 text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-100">
          {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button onClick={shareWhatsApp} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-medium text-white transition hover:opacity-90">
          <MessageCircle className="h-4 w-4" />
          واتساب
        </button>
        <button onClick={onOpenBuyer} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-dark">
          <Eye className="h-4 w-4" />
          معاينة الصفحة
        </button>
      </div>
      <button onClick={onClose} className="mt-3 w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
        تم
      </button>
    </Overlay>
  );
}

/* ---------------- Guarantee Detail (role-aware) ---------------- */

function GuaranteeDetailPage({ id, onBack }: { id: string; onBack: () => void }) {
  const [g, setG] = useState<Guarantee | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(() => currentSession());
  const [role, setRole] = useState<ViewerRole>('buyer');
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  // Payment form state
  const [confirming, setConfirming] = useState(false);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [myBankAccounts, setMyBankAccounts] = useState<BankAccount[]>([]);
  const [paymentRef, setPaymentRef] = useState('');
  const [buyerBankAccount, setBuyerBankAccount] = useState('');
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  // Mandatory buyer registration modal, shown right after «تأكيد الدفع»
  const [showBuyerRegister, setShowBuyerRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regBank, setRegBank] = useState('');
  const [regBankAccount, setRegBankAccount] = useState('');
  const [regErr, setRegErr] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);

  // Action state
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState<string | null>(null);

  // Evidence state
  const [buyerEvidence, setBuyerEvidence] = useState('');
  const [sellerEvidence, setSellerEvidence] = useState('');
  const [submittingEvidence, setSubmittingEvidence] = useState(false);

  // Auto-open dispute on expiry
  const [autoDisputeChecked, setAutoDisputeChecked] = useState(false);
  // Auto-close in seller's favor once the 24h receipt window lapses
  const [autoCloseChecked, setAutoCloseChecked] = useState(false);

  async function load(profileForPage: Profile | null = profile) {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('guarantees')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (err) {
      console.error('guarantee load failed', err);
      setError(`تعذّر تحميل عملية الضامن: ${err.message}`);
    }
    else if (!data) setError('لم يتم العثور على هذه العملية. تأكد من الرابط.');
    else {
      const row = data as Guarantee;
      setG(row);
      setBuyerPhone(row.buyer_phone ?? profileForPage?.phone ?? '');
      setBuyerEvidence(row.buyer_evidence ?? '');
      setSellerEvidence(row.seller_evidence ?? '');
      // Determine role; a viewer who is neither party nor creator (e.g. the
      // buyer opening the shared link before signing in) is treated as buyer.
      const detected = detectRole(row, profileForPage?.phone);
      if (detected) {
        setRole(detected);
      } else if (profileForPage && row.profile_id === profileForPage.id) {
        setRole(row.creator_role === 'buyer' ? 'buyer' : 'seller');
      } else {
        setRole('buyer');
      }
    }
    // My registered bank accounts (profile-level, the only place they are managed)
    if (profileForPage) {
      const mine = await fetchBankAccounts(profileForPage.id);
      setMyBankAccounts(mine);
      const minePrimary = primaryBankAccount(mine);
      if (minePrimary) {
        setBuyerBankAccount((prev) => prev || minePrimary.account_number);
        setRegBank((prev) => prev || minePrimary.bank);
        setRegBankAccount((prev) => prev || minePrimary.account_number);
      }
    }
    const accs = await fetchPaymentAccounts();
    setAccounts(accs);
    if (accs.length > 0) {
      const primary = accs.find((a) => a.is_primary) ?? accs[0];
      setSelectedAccountId(primary.id);
    }
    setLoading(false);
  }

  // 24h receipt window: if the buyer neither confirms nor disputes before the
  // deadline, the transaction closes in the seller's favor.
  const receiptExpired =
    !!g?.receipt_deadline &&
    g?.shipping_status === 'shipped' &&
    g?.status === 'active' &&
    !g?.cancelled_by &&
    new Date(g.receipt_deadline).getTime() <= Date.now();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const savedProfile = currentSession();
      try {
        const syncedProfile = await syncCurrentUserProfile();
        if (cancelled) return;
        const nextProfile = syncedProfile ?? savedProfile;
        setProfile(nextProfile);
        await load(nextProfile);
      } catch (ex) {
        if (cancelled) return;
        console.error('guarantee profile sync failed', ex);
        await load(savedProfile);
        if (!cancelled) setError('تعذّرت مزامنة الحساب. يمكنك تحديث الصفحة والمحاولة مرة أخرى.');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Auto-open dispute when expired and still active
  useEffect(() => {
    if (!g || autoDisputeChecked) return;
    if (g.status !== 'active') return;
    if (!g.expires_at) return;
    if (new Date(g.expires_at).getTime() > Date.now()) return;
    // Expired — auto-open dispute
    setAutoDisputeChecked(true);
    openDispute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, autoDisputeChecked]);

  // Auto-close for the seller when the 24h receipt window expires
  useEffect(() => {
    if (!g || autoCloseChecked) return;
    if (!receiptExpired) return;
    setAutoCloseChecked(true);
    autoCloseForSeller();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, autoCloseChecked, receiptExpired]);
  async function openDispute() {
    if (!g) return;
    setBusy(true);
    const deadline = new Date(Date.now() + DISPUTE_EVIDENCE_HOURS * 60 * 60 * 1000).toISOString();
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        status: 'disputed',
        dispute_status: 'open',
        dispute_opened_at: new Date().toISOString(),
        dispute_deadline: deadline,
      })
      .eq('id', g.id)
      .select()
      .single();
    setBusy(false);
    if (!err && data) setG(data as Guarantee);
  }

  function confirmPayment() {
    if (!g) return;
    setPhoneErr(null);
    if (!buyerPhone.trim()) {
      setPhoneErr('يرجى إدخال رقم هاتفك لتأكيد الدفع.');
      return;
    }
    const ref = paymentRef.trim();
    if (!ref) {
      setPhoneErr('يرجى إدخال آخر 5 أرقام من إيصال التحويل.');
      return;
    }
    if (!/^\d{5}$/.test(ref)) {
      setPhoneErr('أدخل آخر 5 أرقام فقط من الإيصال.');
      return;
    }
    // A signed-in user skips account registration entirely: the payment
    // confirmation is applied directly from their existing profile.
    if (profile) {
      void confirmPaidPayment();
      return;
    }
    // Payment is confirmed after the buyer completes the mandatory account
    // registration in the next step.
    const savedAccount = primaryBankAccount(myBankAccounts);
    setRegPhone(normalizePhone(buyerPhone));
    setRegName(g.buyer_name ?? '');
    setRegEmail('');
    setRegBank((prev) => prev || savedAccount?.bank || '');
    setRegBankAccount((prev) => prev || buyerBankAccount.trim() || savedAccount?.account_number || '');
    setShowBuyerRegister(true);
  }

  async function confirmPaidPayment() {
    if (!g || !profile) return;
    setConfirming(true);
    const primary = primaryBankAccount(myBankAccounts);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        payment_status: 'paid',
        paid_at: new Date().toISOString(),
        buyer_phone: normalizePhone(buyerPhone),
        buyer_bank: primary?.bank ?? g.buyer_bank ?? null,
        buyer_bank_account: buyerBankAccount.trim() || primary?.account_number || g.buyer_bank_account || null,
        payment_ref: paymentRef.trim(),
      })
      .eq('id', g.id)
      .select()
      .single();
    setConfirming(false);
    if (err || !data) {
      console.error('buyer payment confirm failed', err);
      setPhoneErr('حدث خطأ أثناء تأكيد الدفع. حاول مرة أخرى.');
      return;
    }
    setG(data as Guarantee);
  }

  async function submitBuyerRegistration() {
    if (!g) return;
    setRegErr(null);
    setConfirming(true);
    try {
      if (regPassword.length < 6) throw new Error('اختر كلمة سر من 6 أحرف أو أرقام على الأقل.');
      if (regPassword !== regConfirmPassword) throw new Error('كلمتا السر غير متطابقتين.');
      const prof = await signUpWithPassword({ email: regEmail, password: regPassword, phone: regPhone, name: regName, remember: true });
      // Persist the entered bank account on the profile so the buyer never
      // has to type it again in future deals.
      if (!myBankAccounts.some((a) => a.account_number === regBankAccount.trim())) {
        try {
          const created = await addBankAccount({
            profile_id: prof.id,
            account_name: regName.trim() || prof.display_name,
            bank: regBank,
            account_number: regBankAccount.trim(),
            is_primary: myBankAccounts.length === 0,
          });
          setMyBankAccounts((prev) => [...prev, created]);
        } catch (ex) {
          console.error('buyer bank account persist failed', ex);
        }
      }
      const { data, error: err } = await supabase
        .from('guarantees')
        .update({
          payment_status: 'paid',
          paid_at: new Date().toISOString(),
          buyer_phone: normalizePhone(regPhone),
          buyer_bank: regBank,
          buyer_bank_account: regBankAccount.trim(),
          payment_ref: paymentRef.trim(),
        })
        .eq('id', g.id)
        .select()
        .single();
      if (err || !data) {
        console.error('buyer payment confirm failed', err);
        setRegErr('حدث خطأ أثناء تأكيد الدفع. حاول مرة أخرى.');
        setConfirming(false);
        return;
      }
      setG(data as Guarantee);
      setShowBuyerRegister(false);
    } catch (ex) {
      if (ex instanceof Error && ex.message) setRegErr(ex.message);
      else {
        console.error('buyer registration failed', ex);
        setRegErr('تعذّر إنشاء الحساب. حاول مرة أخرى.');
      }
    }
    setConfirming(false);
  }

  async function saveBuyerBankAccount() {
    if (!g || !buyerBankAccount.trim()) return;
    await supabase
      .from('guarantees')
      .update({
        buyer_bank: primaryBankAccount(myBankAccounts)?.bank ?? g.buyer_bank ?? null,
        buyer_bank_account: buyerBankAccount.trim(),
      })
      .eq('id', g.id);
  }

  async function cancelOperation() {
    if (!g) return;
    setBusy(true);
    setActionErr(null);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        status: 'disputed',
        cancelled_by: role,
        cancelled_at: new Date().toISOString(),
        payment_status: g.payment_status === 'paid' || g.payment_status === 'verified' ? 'refunded' : g.payment_status,
      })
      .eq('id', g.id)
      .select()
      .single();
    setBusy(false);
    if (err) {
      setActionErr('حدث خطأ أثناء الإلغاء. حاول مرة أخرى.');
      return;
    }
    setG(data as Guarantee);
  }

  async function markShipped() {
    if (!g) return;
    setBusy(true);
    setActionErr(null);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        shipping_status: 'shipped',
        shipped_at: new Date().toISOString(),
        receipt_deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      })
      .eq('id', g.id)
      .select()
      .single();
    setBusy(false);
    if (err) {
      setActionErr('حدث خطأ. حاول مرة أخرى.');
      return;
    }
    setG(data as Guarantee);
  }

  async function markReceived() {
    if (!g) return;
    setBusy(true);
    setActionErr(null);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        shipping_status: 'received',
        received_at: new Date().toISOString(),
      })
      .eq('id', g.id)
      .select()
      .single();
    setBusy(false);
    if (err) {
      setActionErr('حدث خطأ. حاول مرة أخرى.');
      return;
    }
    setG(data as Guarantee);
  }

  async function autoCloseForSeller() {
    if (!g) return;
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        status: 'completed',
        shipping_status: 'received',
        received_at: g.received_at ?? new Date().toISOString(),
        auto_closed_at: new Date().toISOString(),
      })
      .eq('id', g.id)
      .eq('status', 'active')
      .select()
      .single();
    if (!err && data) setG(data as Guarantee);
  }

  function openWhatsAppForBuyer() {
    if (!g) return;
    const link = `${window.location.origin}${window.location.pathname}?g=${g.id}`;
    const msg = `لقد أكدت تسليم "${g.item_name ?? 'الشيء المضمون'}" في عملية الضامن بقيمة ${formatCurrency(Number(g.amount))}. يرجى تأكيد الاستلام عبر الرابط: ${link}`;
    // wa.me needs full international format: local 0-prefixed -> 249 prefix.
    let digits = normalizePhone(g.buyer_phone).replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '249' + digits.slice(1);
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  async function submitBuyerEvidence() {
    if (!g || !buyerEvidence.trim()) return;
    setSubmittingEvidence(true);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        buyer_evidence: buyerEvidence.trim(),
        buyer_evidence_at: new Date().toISOString(),
      })
      .eq('id', g.id)
      .select()
      .single();
    setSubmittingEvidence(false);
    if (err) return;
    setG(data as Guarantee);
  }

  async function submitSellerEvidence() {
    if (!g || !sellerEvidence.trim()) return;
    setSubmittingEvidence(true);
    const { data, error: err } = await supabase
      .from('guarantees')
      .update({
        seller_evidence: sellerEvidence.trim(),
        seller_evidence_at: new Date().toISOString(),
      })
      .eq('id', g.id)
      .select()
      .single();
    setSubmittingEvidence(false);
    if (err) return;
    setG(data as Guarantee);
  }

  if (loading) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-brand" />
      </div>
    );
  }

  if (error) {
    return (
      <div dir="rtl" className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-red-600">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <p className="mt-4 text-base font-semibold text-slate-800">{error}</p>
        <button onClick={onBack} className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">
          العودة للرئيسية
        </button>
      </div>
    );
  }

  if (!g) return null;

  const isPaid = g.payment_status === 'paid' || g.payment_status === 'verified' || g.payment_status === 'released';
  const durationText = g.duration_value && g.duration_unit ? formatDuration(Number(g.duration_value), g.duration_unit) : 'غير محددة';
  const recipientLabel = role === 'seller' ? 'المشتري' : 'البائع';
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts.find((a) => a.is_primary) ?? accounts[0] ?? null;

  const canCancel =
    g.status === 'active' &&
    g.shipping_status !== 'received' &&
    !g.cancelled_by;

  const canShip = role === 'seller' && (g.payment_status === 'paid' || g.payment_status === 'verified') && g.shipping_status === 'pending' && g.status === 'active';
  const canConfirmReceive = role === 'buyer' && g.shipping_status === 'shipped' && g.status === 'active';
  const isReceived = g.shipping_status === 'received' || !!g.auto_closed_at;

  const isDisputeOpen = g.dispute_status === 'open';
  const isDisputeResolved = g.dispute_status === 'resolved';
  const disputeExpired = g.dispute_deadline ? new Date(g.dispute_deadline).getTime() < Date.now() : false;

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-gray-100 via-white to-slate-50 text-slate-900 font-sans">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-4 sm:px-6">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            رجوع
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowShare(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-bold text-slate-600 transition hover:border-blue-200 hover:text-brand"
              aria-label={`مشاركة الرابط مع ${recipientLabel}`}
            >
              <Share2 className="h-4 w-4" />
              مشاركة الرابط
            </button>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold">الضامن</span>
          </div>
        </div>
      </header>

      {showShare && (
        <ShareModal
          g={g}
          title="إرسال رابط العملية"
          onClose={() => setShowShare(false)}
          onOpenBuyer={() => setShowShare(false)}
        />
      )}

      <main className="mx-auto max-w-xl px-5 py-10 leading-relaxed sm:px-8 sm:py-12">
        {/* Role badge */}
        <div className="mb-4 flex items-center justify-center">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${
            role === 'seller' ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'bg-green-50 text-green-700 ring-1 ring-green-200'
          }`}>
            {role === 'seller' ? <User className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
            {role === 'seller' ? 'أنت البائع' : 'أنت المشتري'}
          </span>
        </div>

        <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-brand">
              <Share2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-slate-800">شارك رابط العملية مع {recipientLabel}</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">أرسل الرابط حتى يفتح {recipientLabel} صفحة الضمان ويتابع الخطوة المطلوبة منه.</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowShare(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2.5 text-xs font-bold text-white transition hover:bg-brand-dark"
            >
              <Share2 className="h-4 w-4" />
              مشاركة مع {recipientLabel}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              رجوع
            </button>
          </div>
        </div>

        {/* Combined summary card with parties + details */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {/* Parties */}
          <div className="flex items-center justify-between">
            <div className="flex flex-col items-center gap-1.5">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${isPaid ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                <User className="h-6 w-6" />
              </div>
              <p className="max-w-[5rem] truncate text-xs font-bold text-slate-700">{g.seller_name}</p>
              <p className="text-[10px] text-slate-400">البائع</p>
            </div>
            <div className="flex flex-1 flex-col items-center gap-0.5">
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className={`h-0.5 w-5 rounded-full ${isPaid ? 'bg-green-400' : 'bg-slate-200'}`} />
                <ArrowLeft className={`h-3 w-3 ${isPaid ? 'text-green-500' : 'text-slate-300'}`} />
              </div>
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${isPaid ? 'bg-green-600 text-white shadow-lg shadow-green-100' : 'bg-slate-800 text-white shadow-lg shadow-gray-200'}`}>
                {isPaid ? <CheckCircle2 className="h-7 w-7" /> : <Shield className="h-6 w-6" />}
              </div>
              <p className={`text-[10px] font-bold ${isPaid ? 'text-green-700' : 'text-slate-900'}`}>{formatCurrency(Number(g.amount))}</p>
              <div className="flex items-center gap-1.5">
                <ArrowLeft className={`h-3 w-3 rotate-180 ${isPaid ? 'text-green-500' : 'text-slate-300'}`} />
                <span className={`h-0.5 w-5 rounded-full ${isPaid ? 'bg-green-400' : 'bg-slate-200'}`} />
              </div>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${isPaid ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                <User className="h-6 w-6" />
              </div>
              <p className="max-w-[5rem] truncate text-xs font-bold text-slate-700">{g.buyer_name}</p>
              <p className="text-[10px] text-slate-400">المشتري</p>
            </div>
          </div>

          {isPaid && (
            <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-green-50 px-4 py-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
              <p className="text-xs font-bold text-green-700">{PAYMENT_LABEL[g.payment_status]}</p>
            </div>
          )}

          {/* Step tracker inline */}
          {!g.cancelled_by && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <StepDot num={1} label="التفاصيل" done />
              <StepLine done={isPaid} />
              <StepDot num={2} label="الدفع" done={isPaid} active={!isPaid} />
              <StepLine done={g.shipping_status === 'received'} />
              <StepDot num={3} label="التسليم" done={g.shipping_status === 'shipped' || g.shipping_status === 'received'} active={g.shipping_status === 'pending' && isPaid} />
              <StepLine done={g.shipping_status === 'received'} />
              <StepDot num={4} label="التأكيد" done={g.shipping_status === 'received'} active={g.shipping_status === 'shipped'} />
            </div>
          )}

          {/* Item details */}
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-gray-100 px-3 py-2">
              <p className="text-xs text-brand">رقم العملية</p>
              <p className="font-mono text-base font-extrabold tracking-wider text-brand-dark" dir="ltr">
                #{g.tx_number ?? '—'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-400">الشيء المضمون</p>
              <p className="font-bold text-slate-800">{g.item_name || '—'}</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-400">المبلغ</p>
              <p className="font-bold text-green-700">{formatCurrency(Number(g.amount))}</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-400">المدة</p>
              <p className="font-semibold text-slate-700">{durationText}</p>
            </div>
            {g.expires_at && (
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-400">تنتهي في</p>
                <p className="font-semibold text-slate-700">{formatDate(g.expires_at)}</p>
              </div>
            )}
          </div>
          {g.notes && (
            <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
              <p className="mb-1 text-xs font-medium text-slate-500">ملاحظات</p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{g.notes}</p>
            </div>
          )}
        </div>

        {/* Bank account warning */}
        {!g.cancelled_by && ((role === 'seller' && (!g.seller_bank || !g.seller_bank_account)) || (role === 'buyer' && !g.buyer_bank_account && !buyerBankAccount.trim())) && (
          <div className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-center">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-amber-100">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            </div>
            <p className="text-sm font-bold text-amber-800">
              {role === 'seller' ? 'لم تكمل بيانات حسابك البنكي بعد' : 'لم تكمل بيانات حسابك البنكي بعد'}
            </p>
            <p className="mt-1 text-xs text-amber-600">
              {role === 'seller'
                ? 'أدخل رقم حسابك البنكي واحفظه ليتم تحويل أموالك إليه بعد استلام المشتري للشيء وتأكيده.'
                : 'أدخل رقم حسابك البنكي واحفظه ليتم استرداد أموالك إليه في حال تعثّر العملية أو إلغائها.'}
            </p>
            <p className="mt-2 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800">
              تنبيه: يجب أن يكون الحساب البنكي باسمك الشخصي. لا نقبل تحويلات لطرف خارجي.
            </p>
          </div>
        )}

        {/* Cancellation alert */}
        {g.cancelled_by && (
          <div className="mt-4 rounded-2xl border-2 border-gray-200 bg-gray-100 p-5 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-gray-200">
              <Ban className="h-6 w-6 text-red-600" />
            </div>
            <p className="text-sm font-bold text-red-700">
              {g.cancelled_by === role
                ? 'لقد قمت بإلغاء العملية'
                : 'الطرف الآخر قام بإلغاء العملية'}
            </p>
            {g.cancelled_at && (
              <p className="mt-1 text-xs text-red-600">{formatDateTime(g.cancelled_at)}</p>
            )}
            {g.payment_status === 'refunded' && (
              <p className="mt-2 text-xs text-red-600">
                سيتم استرداد المبلغ للحساب البنكي المسجل.
              </p>
            )}
          </div>
        )}

        {/* Dispute alert */}
        {(isDisputeOpen || g.status === 'disputed') && !g.cancelled_by && (
          <DisputeAlert
            g={g}
            isDisputeOpen={isDisputeOpen}
            isDisputeResolved={isDisputeResolved}
            disputeExpired={disputeExpired}
          />
        )}

        {/* Delivery / Receipt section */}
        {(isDisputeResolved || (isPaid && !g.cancelled_by)) && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            {isDisputeResolved && g.dispute_resolution ? (
              <div className="rounded-xl border-2 border-gray-200 bg-gray-100/50 p-4 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-gray-200 text-red-600">
                  <Gavel className="h-5 w-5" />
                </div>
                <p className="text-sm font-bold text-red-700">الفصل وإرجاع الأموال</p>
                <p className="mt-2 text-sm font-medium text-slate-700">
                  قرار الإدارة: {DISPUTE_RESOLUTION_LABEL[g.dispute_resolution]}
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  {g.dispute_resolution === 'refund_buyer'
                    ? role === 'buyer'
                      ? 'صدر الحكم لصالحك. سيتم إرجاع الأموال إلى حسابك البنكي المسجل.'
                      : 'صدر الحكم لصالح المشتري. سيتم إرجاع الأموال إلى حسابه البنكي المسجل.'
                    : g.dispute_resolution === 'release_seller'
                      ? role === 'seller'
                        ? 'صدر الحكم لصالحك. سيتم تحويل الأموال إلى حسابك البنكي المسجل.'
                        : 'صدر الحكم لصالح البائع. سيتم تحويل الأموال إلى حسابه البنكي المسجل.'
                      : 'صدر قرار بالمرتجع المشروط وفق الشروط التي حددتها الإدارة.'}
                </p>
              </div>
            ) : (
              <>
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Package className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-slate-800">التسليم والاستلام</h2>
            </div>

            {/* Step 1: Seller delivers */}
            <div className={`rounded-xl border-2 p-4 transition ${
              g.shipping_status === 'pending'
                ? 'border-blue-200 bg-blue-50/50'
                : 'border-slate-200 bg-slate-50'
            }`}>
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  g.shipping_status === 'pending' ? 'bg-blue-100 text-blue-600' : 'bg-green-100 text-green-700'
                }`}>
                  {g.shipping_status === 'pending' ? <Package className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800">البائع يرسل السلعة</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {g.shipping_status === 'pending'
                      ? role === 'seller'
                        ? 'اضغط الزر أدناه لتأكيد أنك أرسلت الشيء للمشتري.'
                        : 'بانتظار أن يرسل البائع السلعة.'
                      : g.shipped_at
                        ? `تم إرسال السلعة في ${formatDateTime(g.shipped_at)}`
                        : 'تم إرسال السلعة.'
                    }
                  </p>
                  {canShip && (
                    <button
                      onClick={markShipped}
                      disabled={busy}
                      className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-dark disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Package className="h-5 w-5" />}
                      تأكيد إرسال السلعة
                    </button>
                  )}
                  {role === 'seller' && g.shipping_status !== 'pending' && (
                    <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-sm font-bold text-slate-900">
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                      تم تأكيد إرسال السلعة
                    </div>
                  )}
                  {role === 'seller' && g.shipping_status !== 'pending' && g.buyer_phone && (
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        openWhatsAppForBuyer();
                      }}
                      className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
                    >
                      <MessageCircle className="h-5 w-5" />
                      إرسال رابط العملية للمشتري عبر واتساب
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Connector */}
            <div className="flex justify-center py-1">
              <div className={`h-6 w-0.5 rounded-full ${g.shipping_status === 'shipped' || g.shipping_status === 'received' ? 'bg-gray-300' : 'bg-slate-200'}`} />
            </div>

            {/* Step 2: Buyer confirms receipt */}
            <div className={`rounded-xl border-2 p-4 transition ${
              g.shipping_status === 'shipped'
                ? 'border-gray-300 bg-gray-100/50'
                : g.shipping_status === 'received'
                  ? 'border-gray-200 bg-gray-100'
                  : 'border-slate-200 bg-slate-50 opacity-70'
            }`}>
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  g.shipping_status === 'received'
                    ? 'bg-green-100 text-green-700'
                    : g.shipping_status === 'shipped'
                      ? 'bg-amber-100 text-amber-600'
                      : 'bg-slate-200 text-slate-400'
                }`}>
                  {g.shipping_status === 'received'
                    ? <CheckCircle2 className="h-5 w-5" />
                    : <PackageCheck className="h-5 w-5" />
                  }
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800">المشتري يؤكد الاستلام</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {g.shipping_status === 'pending'
                      ? 'يتوفر هذا الخيار بعد تأكيد البائع للتسليم.'
                      : g.shipping_status === 'shipped'
                        ? role === 'buyer'
                          ? 'اضغط الزر أدناه لتأكيد أنك استلمت الشيء واطمأننت له.'
                          : 'بانتظار أن يؤكد المشتري الاستلام.'
                        : g.received_at
                          ? `تم تأكيد الاستلام في ${formatDateTime(g.received_at)}`
                          : 'تم تأكيد الاستلام.'
                      }
                  </p>
                  {canConfirmReceive && g.receipt_deadline && (
                    <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-amber-700">
                        <Clock className="h-3.5 w-3.5" />
                        <span>الوقت المتبقي لتأكيد الاستلام أو فتح نزاع:</span>
                      </div>
                      <CountdownTimer expiresAt={g.receipt_deadline} />
                      <p className="mt-1 text-[11px] text-amber-600">
                        إذا انتهت المدة دون تأكيد أو نزاع، تُغلق العملية تلقائياً لصالح البائع.
                      </p>
                    </div>
                  )}
                  {canConfirmReceive && (
                    <button
                      onClick={markReceived}
                      disabled={busy}
                      className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-dark disabled:opacity-60"
                    >
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <PackageCheck className="h-5 w-5" />}
                      تأكيد الاستلام والموافقة عليه
                    </button>
                  )}
                  {role === 'buyer' && g.shipping_status === 'received' && (
                    <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-sm font-bold text-slate-900">
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                      تم تأكيد الاستلام والموافقة عليه
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Completion handshake — replaces the plain check mark */}
            {isReceived && (
              <div className="anim-scale-in mt-4 flex flex-col items-center rounded-xl bg-green-50 py-4 text-center">
                <Handshake className="h-12 w-12 text-green-600" />
                <p className="mt-2 text-sm font-bold text-green-700">تمت المصافحة — اكتملت العملية بنجاح</p>
              </div>
            )}
              </>
            )}
          </div>
        )}

        {/* Countdown — shown once, with expiry warning; hidden once the transaction completes */}
        {g.expires_at && g.status === 'active' && !g.cancelled_by && !isReceived && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
            <div className="flex items-center justify-center gap-2 text-slate-500">
              <Clock className="h-4 w-4" />
              <span className="text-xs font-medium">الوقت المتبقي للضامن</span>
            </div>
            <CountdownTimer expiresAt={g.expires_at} />
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
              تنبيه: الوقت المتبقي هو لإتمام العملية. عند انتهائه تُلغى العملية للطرفين.
            </p>
          </div>
        )}

        {/* Payment section */}
        {!g.cancelled_by && (
          isPaid ? (
            role === 'buyer' ? (
              <div className="mt-6 rounded-2xl border-2 border-gray-200 bg-gray-100/50 p-5">
                <div className="rounded-xl bg-white p-6 text-center ring-1 ring-gray-200">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                    <CheckCircle2 className="h-10 w-10 text-green-600" />
                  </div>
                  <p className="mt-3 text-lg font-bold text-green-700">تم تأكيد الدفع بنجاح</p>
                  <p className="mt-1 text-sm text-slate-500">
                    أموالك تحجز في النظام حتى انتهاء المدة أو إنهاء العملية.
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {g.paid_at ? `تأكد الدفع في ${formatDateTime(g.paid_at)}` : ''}
                  </p>
                  {g.payment_ref && (
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 text-center">
                      <p className="text-xs text-slate-500">آخر 5 أرقام من إيصال التحويل</p>
                      <p dir="ltr" className="mt-1 text-2xl font-bold tracking-[0.3em] text-green-700">{g.payment_ref}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-100 px-4 py-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
                <p className="text-sm font-medium text-green-700">
                  أكّد المشتري الدفع — الأموال محجوزة في النظام وستُحوّل إلى حسابك بعد تأكيد الاستلام.
                </p>
              </div>
            )
          ) : role === 'buyer' ? (            <>
              {/* Step 2: Transfer to app account */}
              <div className="mt-6 rounded-2xl border-2 border-gray-200 bg-gray-100/50 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-200 text-brand">
                    <span className="text-xs font-bold">2</span>
                  </div>
                  <h2 className="text-sm font-bold text-brand-dark">حوّل المبلغ إلى حساب التطبيق</h2>
                </div>

                {accounts.length > 1 && (
                  <div className="mb-3">
                    <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Banknote className="h-4 w-4 text-slate-400" />
                      اختر حساب الاستلام
                    </span>
                    <select
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className={inputCls}
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bank} — {a.account_name} ({a.account_number})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="rounded-xl border border-dashed border-gray-300 bg-white p-4">
                  {selectedAccount ? (
                    <>
                      <p className="text-xs text-slate-500">{selectedAccount.bank}</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-800">{selectedAccount.account_name}</p>
                      <p dir="ltr" className="mt-1 text-xl font-bold tracking-wide text-brand-dark">{selectedAccount.account_number}</p>
                    </>
                  ) : (
                    <p dir="ltr" className="text-xl font-bold tracking-wide text-brand-dark">{PAYMENT_ACCOUNT}</p>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                    <p className="text-xs text-slate-500">المبلغ المطلوب</p>
                    <p className="text-lg font-bold text-green-700">{formatCurrency(Number(g.amount))}</p>
                  </div>
                </div>
              </div>

              {/* Step 3: Enter details and confirm */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-200 text-brand">
                    <span className="text-xs font-bold">3</span>
                  </div>
                  <h2 className="text-sm font-bold text-slate-800">أدخل بياناتك وأكّد الدفع</h2>
                </div>

                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Phone className="h-4 w-4 text-slate-400" />
                    رقم هاتفك (لتأكيد الدفع)
                  </span>
                  <input
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(toEnglishDigits(e.target.value))}
                    placeholder="09xxxxxxxxx"
                    dir="ltr"
                    className={inputCls}
                  />
                </label>

                {primaryBankAccount(myBankAccounts) ? (
                  <div className="mt-4 rounded-lg bg-gray-100 px-3 py-2 text-xs font-medium text-green-700">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      حسابك البنكي المسجل في ملفك الشخصي سيُستخدم لاسترداد أموالك عند الحاجة.
                    </span>
                  </div>
                ) : (
                  <label className="mt-4 block">
                    <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Banknote className="h-4 w-4 text-slate-400" />
                      رقم حسابك البنكي (لاسترداد أموالك عند الحاجة)
                    </span>
                    <input
                      value={buyerBankAccount}
                      onChange={(e) => setBuyerBankAccount(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 20))}
                      onBlur={saveBuyerBankAccount}
                      placeholder="رقم الحساب"
                      dir="ltr"
                      className={inputCls}
                    />
                    <span className="mt-1 block text-xs text-slate-400">يُستخدم هذا الحساب لإرجاع أموالك في حال إلغاء العملية أو تعثرها.</span>
                  </label>
                )}

                <label className="mt-4 block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <FileText className="h-4 w-4 text-slate-400" />
                    آخر 5 أرقام من إيصال التحويل
                  </span>
                  <input
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 5))}
                    placeholder="مثال: 12345"
                    dir="ltr"
                    inputMode="numeric"
                    className={inputCls}
                  />
                  <span className="mt-1 block text-xs text-slate-400">أدخل آخر 5 أرقام من إيصال التحويل حتى يتأكد التطبيق من عملية الدفع.</span>
                </label>

                {phoneErr && <p className="mt-2 rounded-lg bg-gray-100 px-3 py-2 text-sm text-red-600">{phoneErr}</p>}

                <button
                  onClick={confirmPayment}
                  disabled={confirming}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-dark active:scale-[0.99] disabled:opacity-60"
                >
                  {confirming ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                  تأكيد الدفع
                </button>
                <p className="mt-2 text-center text-xs text-slate-400">
                  بالضغط أنت تؤكد تحويل المبلغ إلى حساب التطبيق.
                </p>
              </div>

              {showBuyerRegister && (
                <Overlay onClose={() => setShowBuyerRegister(false)}>
                  <div className="mb-4 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-green-600 text-white shadow-md shadow-green-200">
                      <Lock className="h-6 w-6" />
                    </div>
                    <h2 className="mt-3 text-lg font-extrabold tracking-tight">أنشئ حسابك لإكمال التأكيد</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      حسابك ضروري لمتابعة العملية وتأكيد الاستلام لاحقاً — وستُستخدم بياناتك البنكية لاسترداد أموالك عند الحاجة.
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitBuyerRegistration();
                    }}
                    className="space-y-3"
                  >
                    <Field label="الاسم الكامل" icon={<User className="h-4 w-4" />}>
                      <input
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="اسمك كما يظهر للطرف الآخر"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="رقم الهاتف" icon={<Phone className="h-4 w-4" />}>
                      <input
                        value={regPhone}
                        onChange={(e) => setRegPhone(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 15))}
                        placeholder="09xxxxxxxxx"
                        dir="ltr"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="البريد الإلكتروني" icon={<MessageCircle className="h-4 w-4" />}>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="name@example.com"
                        dir="ltr"
                        autoComplete="email"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="كلمة السر" icon={<Lock className="h-4 w-4" />}>
                      <input
                        type="password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="6 أحرف أو أرقام على الأقل"
                        dir="ltr"
                        autoComplete="new-password"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="تأكيد كلمة السر" icon={<Lock className="h-4 w-4" />}>
                      <input
                        type="password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="أعد كتابة كلمة السر"
                        dir="ltr"
                        autoComplete="new-password"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="اسم البنك (للاسترداد)" icon={<Banknote className="h-4 w-4" />}>
                      <select
                        value={regBank}
                        onChange={(e) => setRegBank(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">اختر بنكك</option>
                        {BANKS_LIST.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="رقم الحساب البنكي (للاسترداد)" icon={<Hash className="h-4 w-4" />}>
                      <input
                        value={regBankAccount}
                        onChange={(e) => setRegBankAccount(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 20))}
                        placeholder="رقم الحساب"
                        dir="ltr"
                        inputMode="numeric"
                        className={inputCls}
                      />
                      <span className="mt-1 block text-xs text-slate-400">يُستخدم هذا الحساب لإرجاع أموالك في حال إلغاء العملية أو تعثرها.</span>
                    </Field>

                    {regErr && <p className="rounded-lg bg-gray-100 px-3 py-2 text-sm text-red-600">{regErr}</p>}

                    <button
                      type="submit"
                      disabled={confirming}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-green-700 active:scale-[0.99] disabled:opacity-60"
                    >
                      {confirming ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                      إتمام التسجيل والدفع
                    </button>
                  </form>
                </Overlay>
              )}
            </>
          ) : (
            /* Seller view: payment status of the transaction */
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {g.cancelled_by || isDisputeOpen || g.status === 'disputed' || (g.expires_at && new Date(g.expires_at).getTime() <= Date.now()) ? (
                <>
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-red-700">
                      <Gavel className="h-4 w-4" />
                    </div>
                    <h2 className="text-sm font-bold text-red-700">العملية في مسار النزاع</h2>
                  </div>
                  <p className="text-sm text-slate-600">
                    الرجاء إرسال أدلتك وأي مستند مرتبط بالعملية لحفظ حقك.
                  </p>
                  <div className="mt-3">
                    <WhatsAppSupportButton
                      context={`أدلة نزاع عملية الضامن رقم ${g.tx_number ?? ''} — ${g.item_name ?? 'الشيء المضمون'} — أحتاج إلى إرسال أدلتي عبر واتساب.`}
                      full
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-3 flex items-center gap-2">
                    <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                      g.payment_status === 'unpaid' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
                    }`}>
                      {g.payment_status === 'unpaid' ? <Clock className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    </div>
                    <h2 className="text-sm font-bold text-slate-800">
                      {g.payment_status === 'unpaid'
                        ? 'بانتظار دفع المشتري'
                        : g.payment_status === 'paid'
                          ? 'تم تأكيد الدفع من المشتري - بانتظار التحقق / التسليم'
                          : 'المبلغ محجوز بأمان - بانتظار إرسال السلعة'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-500">
                    {g.payment_status === 'unpaid'
                      ? 'شارك الرابط مع المشتري ليقوم بإكمال الدفع. ستظهر حالة الدفع هنا بمجرد تأكيده.'
                      : g.payment_status === 'paid'
                        ? 'أكّد المشتري الدفع وأرسل رقم الإيصال. بمجرد التحقق من الإدارة يُحجز المبلغ بأمان ويمكنك إرسال السلعة.'
                        : 'تم التحقق من الدفع والمبلغ محجوز بأمان. أرسل السلعة للمشتري ثم أكّد الإرسال من قسم التسليم والاستلام.'}
                  </p>
                  {g.payment_status !== 'unpaid' && g.payment_ref && (
                    <div className="mt-3 flex items-center justify-between rounded-lg bg-gray-100 px-3 py-2">
                      <span className="text-xs text-slate-500">مرجع الدفع (آخر 5 أرقام)</span>
                      <span dir="ltr" className="text-sm font-bold tracking-[0.2em] text-green-700">{g.payment_ref}</span>
                    </div>
                  )}
                  {g.seller_bank && g.seller_bank_account ? (
                    <p className="mt-3 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-xs font-medium text-green-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      حسابك البنكي المسجل في ملفك الشخصي سيُستخدم لتحويل أموالك بعد استلام المشتري وتأكيده.
                    </p>
                  ) : (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                      لم تسجل حسابك البنكي بعد — أضفه من ملفك الشخصي ليتم تحويل أموالك إليه بعد استلام المشتري وتأكيده.
                    </p>
                  )}
                </>
              )}
            </div>
          )
        )}

        {/* Evidence section (dispute) */}
        {(isDisputeOpen || isDisputeResolved) && !g.cancelled_by && (
          <div className="mt-6 rounded-2xl border-2 border-gray-200 bg-gray-100/50 p-5">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-200 text-red-600">
                <Gavel className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-bold text-red-700">رفع الأدلة</h2>
            </div>

            {!isDisputeResolved && g.dispute_deadline && (
              <div className={`mb-4 rounded-lg px-4 py-3 text-center ${disputeExpired ? 'bg-gray-200 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                {disputeExpired ? (
                  <p className="text-xs font-medium">انتهت مهلة رفع الأدلة. سيقوم المدير بالفصل في النزاع.</p>
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <p className="text-xs font-medium">المهلة المتبقية لرفع الأدلة (3 أيام):</p>
                    <CountdownTimer compact expiresAt={g.dispute_deadline} />
                  </div>
                )}
              </div>
            )}

            {/* Buyer evidence — visible on the buyer's page only */}
            {role === 'buyer' && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Video className="h-4 w-4 text-blue-500" />
                أدلة المشتري (فيديو فتح الصندوق / Unboxing)
              </p>
              {g.buyer_evidence ? (
                <div>
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{g.buyer_evidence}</p>
                  {g.buyer_evidence_at && (
                    <p className="mt-1 text-xs text-slate-400">رُفع في: {formatDateTime(g.buyer_evidence_at)}</p>
                  )}
                </div>
              ) : role === 'buyer' && !disputeExpired && !isDisputeResolved ? (
                <>
                  <textarea
                    value={buyerEvidence}
                    onChange={(e) => setBuyerEvidence(e.target.value)}
                    rows={3}
                    placeholder="ألصق رابط فيديو فتح الصندوق أو اكتب وصفاً للأدلة..."
                    className={`${inputCls} resize-none`}
                  />
                  <button
                    onClick={submitBuyerEvidence}
                    disabled={submittingEvidence || !buyerEvidence.trim()}
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submittingEvidence ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
                    رفع الأدلة
                  </button>
                </>
              ) : (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-400">لم يرفع المشتري أدلة بعد.</p>
              )}
            </div>
            )}

            {/* Seller evidence — visible on the seller's page only */}
            {role === 'seller' && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Receipt className="h-4 w-4 text-blue-500" />
                أدلة البائع
              </p>
              <p className="mb-3 text-xs leading-5 text-slate-500">
                إيصال التسليم، فيديو لسلامة الغرض وسلامة الشروط، أو أي دليل يثبت سلامة الغرض وتسليمه.
              </p>
              {g.seller_evidence ? (
                <div>
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{g.seller_evidence}</p>
                  {g.seller_evidence_at && (
                    <p className="mt-1 text-xs text-slate-400">رُفع في: {formatDateTime(g.seller_evidence_at)}</p>
                  )}
                </div>
              ) : role === 'seller' && !disputeExpired && !isDisputeResolved ? (
                <>
                  <textarea
                    value={sellerEvidence}
                    onChange={(e) => setSellerEvidence(e.target.value)}
                    rows={3}
                    placeholder="ألصق رابط إيصال التسليم أو فيديو يثبت سلامة الغرض وتسليمه..."
                    className={`${inputCls} resize-none`}
                  />
                  <button
                    onClick={submitSellerEvidence}
                    disabled={submittingEvidence || !sellerEvidence.trim()}
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submittingEvidence ? <Loader2 className="h-4 w-4 animate-spin" /> : <Receipt className="h-4 w-4" />}
                    رفع الأدلة
                  </button>
                </>
              ) : (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-400">لم يرفع البائع أدلة بعد.</p>
              )}
            </div>
            )}

            {/* Dispute resolution */}
            {isDisputeResolved && g.dispute_resolution && (
              <div className="mt-4 rounded-xl border-2 border-slate-300 bg-slate-50 p-4 text-center">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                  <Gavel className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-slate-500">قرار الإدارة</p>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {DISPUTE_RESOLUTION_LABEL[g.dispute_resolution]}
                </p>
                {g.dispute_resolved_at && (
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(g.dispute_resolved_at)}</p>
                )}
                {g.admin_note && (
                  <p className="mt-2 rounded-lg bg-white p-2 text-xs text-slate-600">{g.admin_note}</p>
                )}
              </div>
            )}

            {/* Terms */}
            <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-600">
                <span className="font-bold">تنبيه:</span> إدارة التطبيق هي «الحكم الفصل» بناءً على الأدلة المرفوعة. يحق للإدارة إغلاق النزاع بإصدار أحد القرارات: استرداد كامل للمشتري، إتمام البيع للبائع، أو المرتجع المشروط.
              </p>
            </div>
          </div>
        )}

        {/* Cancel button */}
        {canCancel && (
          <div className="mt-6">
            {actionErr && <p className="mb-2 rounded-lg bg-gray-100 px-3 py-2 text-sm text-red-600">{actionErr}</p>}
            <CancelConfirmButton busy={busy} onConfirm={cancelOperation} />
          </div>
        )}

        {/* WhatsApp support */}
        <div className="mt-6">
          <WhatsAppSupportButton
            context={`استفسار بخصوص عملية ضامن: ${g.item_name ?? g.seller_name} — ${formatCurrency(Number(g.amount))}`}
            full
          />
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          {PAYMENT_LABEL[g.payment_status]} — حالة العملية: {STATUS_LABEL[g.status]}
          {g.shipping_status !== 'pending' && ` — ${SHIPPING_LABEL[g.shipping_status]}`}
        </p>
      </main>
    </div>
  );
}

function CancelConfirmButton({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const [confirm, setConfirm] = useState(false);

  if (!confirm) {
    return (
      <button
        onClick={() => setConfirm(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-4 py-3 text-sm font-bold text-red-600 transition hover:bg-gray-100"
      >
        <Ban className="h-5 w-5" />
        إلغاء العملية
      </button>
    );
  }
  return (
    <div className="rounded-xl border-2 border-gray-200 bg-gray-100 p-4">
      <p className="mb-3 text-sm font-medium text-red-700">
        هل أنت متأكد من إلغاء العملية؟ سيتم إشعار الطرف الآخر ولن يمكن التراجع.
      </p>
      <div className="flex gap-3">
        <button
          onClick={() => setConfirm(false)}
          className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          تراجع
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
          تأكيد الإلغاء
        </button>
      </div>
    </div>
  );
}

function DisputeAlert({
  g,
  isDisputeOpen,
  isDisputeResolved,
  disputeExpired,
}: {
  g: Guarantee;
  isDisputeOpen: boolean;
  isDisputeResolved: boolean;
  disputeExpired: boolean;
}) {
  return (
    <div className="mt-4 rounded-2xl border-2 border-gray-200 bg-gray-100 p-5 text-center">
      <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-gray-200">
        <Gavel className="h-6 w-6 text-red-600" />
      </div>
      {isDisputeOpen && !disputeExpired && (
        <>
          <p className="text-sm font-bold text-red-700">
            هذه العملية دخلت مرحلة النزاع / التحكيم
          </p>
          <p className="mt-1 text-xs text-red-600">
            يرجى رفع أدلتك (فيديو فتح الصندوق للمشتري أو إيصال التسليم للبائع) قبل انتهاء المهلة.
          </p>
          {g.dispute_deadline && (
            <p className="mt-1 text-xs font-bold text-red-600">
              المهلة تنتهي في: {formatDateTime(g.dispute_deadline)}
            </p>
          )}
        </>
      )}
      {isDisputeOpen && disputeExpired && (
        <>
          <p className="text-sm font-bold text-red-700">انتهت مهلة رفع الأدلة</p>
          <p className="mt-1 text-xs text-red-600">
            سيقوم المدير بمراجعة الأدلة وإصدار القرار النهائي.
          </p>
        </>
      )}
      {isDisputeResolved && (
        <>
          <p className="text-sm font-bold text-slate-700">تم إغلاق النزاع بقرار الإدارة</p>
          {g.dispute_resolution && (
            <p className="mt-1 text-xs font-medium text-slate-600">
              القرار: {DISPUTE_RESOLUTION_LABEL[g.dispute_resolution]}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Admin page ---------------- */

function AdminPage({ onBack, adminDebug }: { onBack: () => void; adminDebug: AdminDebugInfo | null }) {
  const [authed, setAuthed] = useState<boolean>(() => Boolean(currentSession()));
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (!authed) {
      setIsAdmin(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const result = await isCurrentUserAdmin();
      if (!cancelled) setIsAdmin(result);
    })();
    return () => { cancelled = true; };
  }, [authed]);

  function logout() {
    clearSession();
    void supabase.auth.signOut();
    setAuthed(false);
    setIsAdmin(null);
  }

  if (!authed) {
    return <LoginPage onDone={() => setAuthed(true)} onBack={onBack} />;
  }
  if (isAdmin === null) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-100">
        <Loader2 className="h-8 w-8 animate-spin text-brand" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div dir="rtl" className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-red-600">
          <Ban className="h-7 w-7" />
        </div>
        <p className="mt-4 text-base font-semibold text-slate-800">هذه الصفحة مخصصة للمدير فقط.</p>
        {adminDebug && <AdminDebugLine info={adminDebug} />}
        <button onClick={onBack} className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">
          العودة للرئيسية
        </button>
      </div>
    );
  }
  return <AdminDashboard onLogout={logout} />;
}

function AdminDebugLine({ info }: { info: AdminDebugInfo }) {
  return (
    <div
      dir="ltr"
      role="status"
      className="mx-auto my-2 w-fit rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-mono text-[11px] text-amber-800"
    >
      debug: uid={info.userId} is_admin={String(info.isAdmin)}
    </div>
  );
}

function LegacyAdminDashboard({ onBack, onLogout }: { onBack: () => void; onLogout: () => void }) {
  const [items, setItems] = useState<Guarantee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'paid' | 'disputed' | 'closed'>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<Guarantee | null>(null);
  const [actionType, setActionType] = useState<'verify' | 'release' | 'cancel' | 'resolve' | null>(null);
  const [detailTarget, setDetailTarget] = useState<Guarantee | null>(null);
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState<NonNullable<DisputeResolution>>('refund_buyer');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('guarantees')
      .select('*')
      .order('created_at', { ascending: false });
    if (err) setError('تعذّر تحميل الصفقات. حاول مرة أخرى.');
    else setItems((data ?? []) as Guarantee[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel('admin-guarantees-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guarantees' }, () => {
        void load();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
    // The dashboard owns this subscription for its lifetime.
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function filtered() {
    return items.filter((g) => {
      if (filter === 'active' && g.status !== 'active') return false;
      if (filter === 'paid' && !(g.payment_status === 'paid' || g.payment_status === 'verified')) return false;
      if (filter === 'disputed' && g.dispute_status !== 'open') return false;
      if (filter === 'closed' && !(g.status === 'completed' || g.status === 'disputed' && g.dispute_status === 'resolved')) return false;
      if (query.trim()) {
        const q = toEnglishDigits(query.trim()).replace(/^#\s*/, '').replace(/\s+/g, '').toLowerCase();
        const hay = `${g.tx_number ?? ''} ${g.seller_name} ${g.buyer_name} ${g.item_name ?? ''} ${g.seller_phone ?? ''} ${g.buyer_phone ?? ''}`.replace(/\s+/g, '').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function openAction(g: Guarantee, type: 'verify' | 'release' | 'cancel' | 'resolve') {
    setActionTarget(g);
    setActionType(type);
    setNote('');
    setResolution('refund_buyer');
  }

  async function confirmAction() {
    if (!actionTarget || !actionType) return;
    setBusy(true);
    const g = actionTarget;
    const now = new Date().toISOString();
    let patch: Partial<Guarantee> & { admin_note?: string | null; admin_action?: string | null; admin_action_at?: string | null };
    let msg = '';
    if (actionType === 'verify') {
      patch = {
        payment_status: 'verified',
        admin_action: 'verified',
        admin_action_at: now,
        admin_note: note.trim() || null,
      };
      msg = `تم التحقق من دفعة عملية "${g.item_name ?? g.seller_name}" — المبلغ محجوز بأمان.`;
    } else if (actionType === 'release') {
      patch = {
        payment_status: 'released',
        status: 'completed',
        admin_action: 'released',
        admin_action_at: now,
        admin_note: note.trim() || null,
      };
      msg = `تم تأكيد الإيداع وإتمام عملية "${g.item_name ?? g.seller_name}".`;
    } else if (actionType === 'cancel') {
      patch = {
        payment_status: 'refunded',
        status: 'disputed',
        admin_action: 'cancelled',
        admin_action_at: now,
        admin_note: note.trim() || null,
        cancelled_at: now,
      };
      msg = `تم إلغاء عملية "${g.item_name ?? g.seller_name}".`;
    } else {
      // resolve dispute
      let resPaymentStatus: PaymentStatus = g.payment_status;
      let resStatus: GuaranteeStatus = 'completed';
      if (resolution === 'refund_buyer') {
        resPaymentStatus = 'refunded';
        resStatus = 'disputed';
      } else if (resolution === 'release_seller') {
        resPaymentStatus = 'released';
        resStatus = 'completed';
      } else {
        resPaymentStatus = 'refunded';
        resStatus = 'disputed';
      }
      patch = {
        dispute_status: 'resolved',
        dispute_resolution: resolution,
        dispute_resolved_at: now,
        payment_status: resPaymentStatus,
        status: resStatus,
        admin_action: `resolved_${resolution}`,
        admin_action_at: now,
        admin_note: note.trim() || null,
      };
      msg = `تم إغلاق النزاع بقرار: ${DISPUTE_RESOLUTION_LABEL[resolution]}.`;
    }
    const { data, error: err } = await supabase
      .from('guarantees')
      .update(patch)
      .eq('id', g.id)
      .select()
      .single();
    setBusy(false);
    if (err) {
      setToast('حدث خطأ أثناء تنفيذ الإجراء. حاول مرة أخرى.');
      setActionTarget(null);
      setActionType(null);
      return;
    }
    setItems((prev) => prev.map((it) => (it.id === g.id ? (data as Guarantee) : it)));
    setToast(msg);
    setActionTarget(null);
    setActionType(null);
  }

  const stats = {
    total: items.length,
    active: items.filter((g) => g.status === 'active').length,
    paidHeld: items.filter((g) => g.payment_status === 'paid' || g.payment_status === 'verified').length,
    disputed: items.filter((g) => g.dispute_status === 'open').length,
    closed: items.filter((g) => g.status === 'completed' || (g.status === 'disputed' && g.dispute_status === 'resolved')).length,
  };

  const list = filtered();
  const payoutDue = items.filter(isPayoutDue);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900 font-sans">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm shadow-gray-200">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">لوحة تحكم المدير</h1>
              <p className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-brand" /> متابعة مباشرة للعمليات</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onBack} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50">
              الرئيسية
            </button>
            <button onClick={onLogout} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800">
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <StatCard label="إجمالي العمليات" value={stats.total} tone="slate" />
          <StatCard label="جارية" value={stats.active} tone="amber" />
          <StatCard label="أموال محجوزة" value={stats.paidHeld} tone="red" />
          <StatCard label="نزاعات" value={stats.disputed} tone="rose" />
          <StatCard label="مغلقة" value={stats.closed} tone="slate" />
        </div>

        {payoutDue.length > 0 && (
          <section className="mt-5 rounded-2xl border-2 border-gray-200 bg-gray-100/70 p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-green-700">تحويلات مستحقة للبائعين</h2>
                <p className="mt-1 text-xs text-green-600">اكتملت خطوة الاستلام وتحتاج هذه العمليات إلى تحويل المبلغ.</p>
              </div>
              <span className="rounded-full bg-green-600 px-2.5 py-1 text-xs font-bold text-white">{payoutDue.length}</span>
            </div>
            <div className="mt-4 space-y-2">
              {payoutDue.map((g) => {
                const hasSellerAccount = Boolean(g.seller_bank && g.seller_bank_account);
                return (
                  <div key={g.id} className="rounded-xl border border-gray-200 bg-white p-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p dir="ltr" className="font-mono text-sm font-bold text-slate-800">#{g.tx_number ?? '—'}</p>
                        <p className="truncate text-xs text-slate-500">{g.item_name || 'عملية ضمان'}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">المبلغ: <span className="font-bold text-green-700">{formatCurrency(Number(g.amount))}</span></p>
                      {hasSellerAccount ? (
                        <p className="mt-1 text-xs font-semibold text-green-700">
                          {g.seller_bank} — <span dir="ltr">{g.seller_bank_account}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-xs font-semibold text-amber-600">بانتظار تسجيل حساب البائع البنكي</p>
                      )}
                      {g.payment_ref && (
                        <p className="mt-1 text-xs font-semibold text-green-700">
                          رقم الإيصال: <span dir="ltr" className="font-mono tracking-[0.15em]">{g.payment_ref}</span>
                        </p>
                      )}
                    </div>
                    {hasSellerAccount && (
                      <button
                        onClick={() => openAction(g, 'release')}
                        className="mt-3 inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-green-700 sm:mt-0 sm:w-auto"
                      >
                        <Download className="h-3.5 w-3.5" />
                        مراجعة الإيداع
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Filters */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
            <FilterChip active={filter === 'all'} onClick={() => setFilter('all')} label="الكل" icon={<ListFilter className="h-3.5 w-3.5" />} />
            <FilterChip active={filter === 'active'} onClick={() => setFilter('active')} label="جارية" />
            <FilterChip active={filter === 'paid'} onClick={() => setFilter('paid')} label="أموال محجوزة" />
            <FilterChip active={filter === 'disputed'} onClick={() => setFilter('disputed')} label="نزاعات" icon={<Gavel className="h-3.5 w-3.5" />} />
            <FilterChip active={filter === 'closed'} onClick={() => setFilter('closed')} label="مغلقة" />
          </div>
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(toEnglishDigits(e.target.value))}
              placeholder="بحث بالاسم أو الهاتف أو رقم العملية..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-9 pl-3 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
            />
          </div>
        </div>

        {/* List */}
        <div className="mt-5">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-slate-400" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-gray-200 bg-gray-100 p-6 text-center">
              <AlertTriangle className="mx-auto h-7 w-7 text-red-600" />
              <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>
              <button onClick={load} className="mt-3 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-dark">
                إعادة المحاولة
              </button>
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm text-slate-500">لا توجد عمليات مطابقة.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {/* Desktop table */}
              <table className="hidden w-full text-right text-sm sm:table">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">رقم العملية</th>
                    <th className="px-4 py-3 font-medium">المبلغ</th>
                    <th className="px-4 py-3 font-medium">الحالة</th>
                    <th className="px-4 py-3 font-medium">الدفع</th>
                    <th className="px-4 py-3 font-medium">التسليم</th>
                    <th className="px-4 py-3 font-medium">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((g) => (
                    <tr key={g.id} className="transition hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p dir="ltr" className="font-mono text-base font-bold text-slate-800">#{g.tx_number ?? '—'}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{g.item_name || 'عملية ضمان'}</p>
                        <p className="text-xs text-slate-400">{formatDate(g.created_at)}</p>
                        {g.payment_ref && (g.payment_status === 'paid' || g.payment_status === 'verified' || g.payment_status === 'released') && (
                          <p dir="ltr" className="mt-0.5 text-xs font-mono text-green-700">ref: {g.payment_ref}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-green-700">{formatCurrency(Number(g.amount))}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={g.status} />
                        {g.cancelled_by && (
                          <p className="mt-1 text-xs text-red-600">
                            ألغى: {g.cancelled_by === 'seller' ? 'البائع' : 'المشتري'}
                          </p>
                        )}
                        {g.dispute_status === 'open' && (
                          <p className="mt-1 text-xs font-medium text-red-600">نزاع مفتوح</p>
                        )}
                      </td>
                      <td className="px-4 py-3"><PaymentDot status={g.payment_status} /></td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-slate-600">{SHIPPING_LABEL[g.shipping_status]}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AdminActions g={g} onVerify={(gg) => openAction(gg, 'verify')} onRelease={(gg) => openAction(gg, 'release')} onCancel={(gg) => openAction(gg, 'cancel')} onResolve={(gg) => openAction(gg, 'resolve')} />
                          <button onClick={() => setDetailTarget(g)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50">
                            <FileText className="h-3.5 w-3.5" />
                            تفاصيل العملية
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile cards */}
              <div className="divide-y divide-slate-100 sm:hidden">
                {list.map((g) => (
                  <div key={g.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">{g.item_name || '—'}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{formatDate(g.created_at)}</p>
                        {g.tx_number && <p dir="ltr" className="mt-0.5 text-xs font-mono text-slate-500">#{g.tx_number}</p>}
                      </div>
                      <p className="shrink-0 font-bold text-green-700">{formatCurrency(Number(g.amount))}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={g.status} />
                        <PaymentDot status={g.payment_status} />
                      </div>
                      <span className="text-xs text-slate-600">{SHIPPING_LABEL[g.shipping_status]}</span>
                    </div>
                    {g.payment_ref && (g.payment_status === 'paid' || g.payment_status === 'verified' || g.payment_status === 'released') && (
                      <div className="mt-2 flex items-center justify-between rounded-lg bg-gray-100 px-3 py-2">
                        <span className="text-xs text-slate-500">مرجع الدفع (آخر 5 أرقام)</span>
                        <span dir="ltr" className="text-sm font-bold tracking-[0.2em] text-green-700">{g.payment_ref}</span>
                      </div>
                    )}
                    {g.cancelled_by && (
                      <p className="mt-2 text-xs text-red-600">
                        ألغى: {g.cancelled_by === 'seller' ? 'البائع' : 'المشتري'}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <AdminActions g={g} onVerify={(gg) => openAction(gg, 'verify')} onRelease={(gg) => openAction(gg, 'release')} onCancel={(gg) => openAction(gg, 'cancel')} onResolve={(gg) => openAction(gg, 'resolve')} />
                      <button onClick={() => setDetailTarget(g)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50">
                        <FileText className="h-3.5 w-3.5" />
                        تفاصيل العملية
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {detailTarget && (
        <Overlay onClose={() => setDetailTarget(null)}>
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">تفاصيل العملية</h2>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p dir="ltr" className="font-mono text-xl font-bold text-slate-900">#{detailTarget.tx_number ?? '—'}</p>
            <p className="mt-1 text-sm font-semibold text-slate-700">{detailTarget.item_name || 'عملية ضمان'}</p>
            <p className="mt-1 text-sm text-slate-500">المبلغ: <span className="font-bold text-green-700">{formatCurrency(Number(detailTarget.amount))}</span></p>
          </div>
          <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">البائع</span>
              <span className="font-semibold text-slate-800">{detailTarget.seller_name}</span>
            </div>
            {detailTarget.seller_phone && <a href={`tel:${detailTarget.seller_phone}`} dir="ltr" className="flex items-center justify-end gap-1 text-blue-600 hover:underline"><Phone className="h-3.5 w-3.5" />{detailTarget.seller_phone}</a>}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
              <span className="text-slate-500">المشتري</span>
              <span className="font-semibold text-slate-800">{detailTarget.buyer_name}</span>
            </div>
            {detailTarget.buyer_phone && <a href={`tel:${detailTarget.buyer_phone}`} dir="ltr" className="flex items-center justify-end gap-1 text-blue-600 hover:underline"><Phone className="h-3.5 w-3.5" />{detailTarget.buyer_phone}</a>}
            {detailTarget.payment_ref && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                <span className="text-slate-500">رقم الإيصال (آخر 5 أرقام)</span>
                <span dir="ltr" className="font-mono text-sm font-bold tracking-[0.2em] text-green-700">{detailTarget.payment_ref}</span>
              </div>
            )}
            {detailTarget.seller_bank && detailTarget.seller_bank_account && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                <span className="text-slate-500">حساب البائع البنكي</span>
                <span className="font-semibold text-slate-800">{detailTarget.seller_bank} — <span dir="ltr">{detailTarget.seller_bank_account}</span></span>
              </div>
            )}
            {detailTarget.buyer_bank && detailTarget.buyer_bank_account && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                <span className="text-slate-500">حساب المشتري البنكي</span>
                <span className="font-semibold text-slate-800">{detailTarget.buyer_bank} — <span dir="ltr">{detailTarget.buyer_bank_account}</span></span>
              </div>
            )}
          </div>
          {isPayoutDue(detailTarget) && (
            <div className="mt-3 rounded-xl border-2 border-gray-200 bg-gray-100 p-4">
              <p className="text-sm font-bold text-green-700">هذه العملية مستحقة للتحويل</p>
              {detailTarget.seller_bank && detailTarget.seller_bank_account ? (
                <>
                  <p className="mt-2 text-xs text-green-600">حساب البائع للتحويل:</p>
                  <p className="mt-1 text-sm font-bold text-green-700">{detailTarget.seller_bank} — <span dir="ltr">{detailTarget.seller_bank_account}</span></p>
                  <button
                    onClick={() => {
                      setDetailTarget(null);
                      openAction(detailTarget, 'release');
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-green-700"
                  >
                    <Download className="h-4 w-4" />
                    مراجعة الإيداع
                  </button>
                </>
              ) : (
                <p className="mt-2 text-xs font-semibold text-amber-700">لا يمكن التحويل حتى يسجل البائع حسابه البنكي.</p>
              )}
            </div>
          )}
          <button onClick={() => setDetailTarget(null)} className="mt-4 w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50">إغلاق</button>
        </Overlay>
      )}

      {/* Action modal */}
      {actionTarget && actionType && (
        <Overlay onClose={() => { setActionTarget(null); setActionType(null); }}>
          <div className="mb-4 flex items-center gap-2">
            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${
              actionType === 'release' ? 'bg-green-50 text-green-700' :
              actionType === 'cancel' ? 'bg-red-50 text-red-600' :
              'bg-amber-50 text-amber-600'
            }`}>
              {actionType === 'release' ? <Download className="h-5 w-5" /> :
               actionType === 'cancel' ? <Ban className="h-5 w-5" /> :
               <Gavel className="h-5 w-5" />}
            </div>
            <h2 className="text-lg font-bold">
              {actionType === 'release' ? 'تأكيد الاستلام والإيداع' :
               actionType === 'cancel' ? 'إلغاء العملية' :
               'الفصل في النزاع'}
            </h2>
          </div>

          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-800">{actionTarget.item_name || '—'}</p>
            <p className="mt-1 text-xs text-slate-500">
              {actionTarget.seller_name} ← {actionTarget.buyer_name} · <span className="font-bold text-green-700">{formatCurrency(Number(actionTarget.amount))}</span>
            </p>
            {(actionTarget.seller_phone || actionTarget.buyer_phone) && (
              <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                {actionTarget.seller_phone && (
                  <p dir="ltr" className="flex items-center gap-1"><Phone className="h-3 w-3" />البائع: {actionTarget.seller_phone}</p>
                )}
                {actionTarget.buyer_phone && (
                  <p dir="ltr" className="flex items-center gap-1"><Phone className="h-3 w-3" />المشتري: {actionTarget.buyer_phone}</p>
                )}
              </div>
            )}
            {actionType === 'release' && actionTarget.payment_ref && (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2">
                <span className="text-xs font-medium text-slate-600">رقم الإيصال (آخر 5 أرقام)</span>
                <span dir="ltr" className="font-mono text-sm font-bold tracking-[0.2em] text-green-700">{actionTarget.payment_ref}</span>
              </div>
            )}
            <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs font-bold text-slate-700">الحسابات البنكية:</p>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">البائع:</span>
                {actionTarget.seller_bank && actionTarget.seller_bank_account ? (
                  <span className="font-medium text-slate-700">
                    {actionTarget.seller_bank} — <span dir="ltr">{actionTarget.seller_bank_account}</span>
                  </span>
                ) : (
                  <span className="font-medium text-amber-600">لم يُسجّل بعد</span>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">المشتري:</span>
                {actionTarget.buyer_bank && actionTarget.buyer_bank_account ? (
                  <span className="font-medium text-slate-700">
                    {actionTarget.buyer_bank} — <span dir="ltr">{actionTarget.buyer_bank_account}</span>
                  </span>
                ) : (
                  <span className="font-medium text-amber-600">لم يُسجّل بعد</span>
                )}
              </div>
            </div>
          </div>

          <p className="mb-3 text-sm text-slate-600">
            {actionType === 'release'
              ? 'سيتم تحويل الأموال إلى البائع وإنهاء العملية كـ«مكتملة». لا يمكن التراجع.'
              : actionType === 'cancel'
              ? 'سيتم إلغاء العملية واسترداد الأموال للمشتري. لا يمكن التراجع.'
              : 'بصفتك الحكم الفصل، اختر القرار المناسب بناءً على الأدلة المرفوعة.'}
          </p>

          {actionType === 'release' && !(actionTarget.seller_bank && actionTarget.seller_bank_account) && (
            <div className="mb-3 rounded-lg border-2 border-gray-200 bg-gray-100 px-4 py-3 text-center">
              <p className="text-sm font-bold text-red-700">لا يمكن تحرير الأموال</p>
              <p className="mt-1 text-xs text-red-600">
                لم يسجّل البائع حسابه البنكي بعد. يجب أن يُسجّل البائع حسابه أولاً قبل تحرير الأموال.
              </p>
            </div>
          )}

          {actionType === 'resolve' && (
            <div className="mb-4 space-y-2">
              <p className="text-xs font-medium text-slate-600">قرار الإدارة:</p>
              {([
                { value: 'refund_buyer', label: 'استرداد كامل للمشتري', icon: <RotateCcw className="h-4 w-4" />, cls: 'text-red-600' },
                { value: 'release_seller', label: 'إتمام البيع للبائع', icon: <CheckCircle2 className="h-4 w-4" />, cls: 'text-green-600' },
                { value: 'conditional_return', label: 'المرتجع المشروط', icon: <Package className="h-4 w-4" />, cls: 'text-amber-600' },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setResolution(opt.value)}
                  className={`flex w-full items-center gap-3 rounded-lg border-2 p-3 text-sm font-medium transition ${
                    resolution === opt.value
                      ? 'border-slate-700 bg-slate-50 text-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className={opt.cls}>{opt.icon}</span>
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <label className="mb-4 block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <FileText className="h-4 w-4 text-slate-400" />
              ملاحظة (اختياري)
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="سبب الإجراء أو تفاصيل القرار..."
              className={`${inputCls} resize-none`}
            />
          </label>

          <div className="flex gap-3">
            <button
              onClick={() => { setActionTarget(null); setActionType(null); }}
              className="flex-1 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              تراجع
            </button>
            <button
              onClick={confirmAction}
              disabled={busy}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white transition disabled:opacity-60 ${
                actionType === 'release' ? 'bg-green-600 hover:bg-green-700' :
                actionType === 'cancel' ? 'bg-red-600 hover:bg-red-700' :
                'bg-slate-800 hover:bg-slate-900'
              }`}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> :
               actionType === 'release' ? <CheckCircle2 className="h-4 w-4" /> :
               actionType === 'cancel' ? <Ban className="h-4 w-4" /> :
               <Gavel className="h-4 w-4" />}
              {actionType === 'release' ? 'تأكيد الإيداع' :
               actionType === 'cancel' ? 'تأكيد الإلغاء' :
               'إصدار القرار'}
            </button>
          </div>
        </Overlay>
      )}

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 animate-[slideUp_0.2s_ease-out]">
          <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
            <Bell className="h-4 w-4 text-amber-400" />
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}

function isPayoutDue(g: Guarantee): boolean {
  const isAutoClosedAfterReceipt = g.status === 'completed' && !!g.auto_closed_at;
  return (g.status === 'active' || isAutoClosedAfterReceipt)
    && (g.payment_status === 'paid' || g.payment_status === 'verified')
    && g.shipping_status === 'received'
    && !g.cancelled_by;
}

function AdminActions({ 
  g,
  onVerify,
  onRelease,
  onCancel,
  onResolve,
}: {
  g: Guarantee;
  onVerify: (g: Guarantee) => void;
  onRelease: (g: Guarantee) => void;
  onCancel: (g: Guarantee) => void;
  onResolve: (g: Guarantee) => void;
}) {
  const canVerify = g.status === 'active' && g.payment_status === 'paid' && !g.cancelled_by;
  const canRelease = isPayoutDue(g) && !!(g.seller_bank && g.seller_bank_account);
  const canCancel = g.status === 'active' && !g.cancelled_by;
  const canResolve = g.dispute_status === 'open';
  if (!canVerify && !canRelease && !canCancel && !canResolve) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {canResolve && (
        <button
          onClick={() => onResolve(g)}
          className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-amber-700"
        >
          <Gavel className="h-3.5 w-3.5" />
          فصل النزاع
        </button>
      )}
      {canVerify && (
        <button
          onClick={() => onVerify(g)}
          className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-sky-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          تحقق من الدفع
        </button>
      )}
      {canRelease && (
        <button
          onClick={() => onRelease(g)}
          className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-green-700"
        >
          <Download className="h-3.5 w-3.5" />
          تأكيد الإيداع
        </button>
      )}
      {canCancel && (
        <button
          onClick={() => onCancel(g)}
          className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-gray-100"
        >
          <Ban className="h-3.5 w-3.5" />
          إلغاء
        </button>
      )}
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: 'slate' | 'amber' | 'red' | 'rose' }) {
  const tones: Record<string, string> = {
    slate: 'text-slate-800',
    amber: 'text-amber-600',
    red: 'text-red-600',
    rose: 'text-rose-600',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tones[tone]}`}>{value}</p>
    </div>
  );
}

function FilterChip({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
        active ? 'bg-brand text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function StepDot({ num, label, done, active }: { num: number; label: string; done?: boolean; active?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
        done ? 'bg-green-600 text-white' : active ? 'bg-gray-200 text-brand ring-2 ring-gray-300' : 'bg-slate-100 text-slate-400'
      }`}>
        {done ? <Check className="h-4 w-4" /> : num}
      </div>
      <span className={`text-[10px] font-medium ${done || active ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
    </div>
  );
}

function StepLine({ done }: { done: boolean }) {
  return <span className={`h-0.5 flex-1 rounded-full transition ${done ? 'bg-green-500' : 'bg-slate-200'}`} />;
}

function CountdownTimer({ expiresAt, compact }: { expiresAt: string; compact?: boolean }) {
  const [remaining, setRemaining] = useState(() => countdown(expiresAt));

  useEffect(() => {
    const t = setInterval(() => setRemaining(countdown(expiresAt)), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);

  const digits = `${remaining.days > 0 ? `${remaining.days}d ` : ''}${String(remaining.hours).padStart(2, '0')}:${String(remaining.minutes).padStart(2, '0')}:${String(remaining.seconds).padStart(2, '0')}`;

  if (remaining.expired) {
    return compact
      ? <span className="font-mono text-sm font-bold tabular-nums">انتهت المدة</span>
      : <p className="mt-1 text-lg font-bold text-slate-900">انتهت المدة</p>;
  }

  if (compact) {
    return (
      <span dir="ltr" className="inline-block font-mono text-sm font-bold tabular-nums text-amber-800">
        {digits}
      </span>
    );
  }

  return (
    <p
      dir="ltr"
      className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900"
    >
      {digits}
    </p>
  );
}

/* ---------------- WhatsApp Support ---------------- */

function WhatsAppSupportButton({ context, compact, full }: { context: string; compact?: boolean; full?: boolean }) {
  const message = `السلام عليكم، أحتاج المساعدة. ${context}`;
  const link = buildWhatsAppLink(message);

  if (compact) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#25D366]/30 bg-[#25D366]/10 px-3 py-2 text-xs font-medium text-[#128C7E] transition hover:bg-[#25D366]/20"
        title="الدعم الفني للشكاوى والاستفسارات"
      >
        <HelpCircle className="h-4 w-4" />
        <span className="hidden sm:inline">الدعم الفني</span>
      </a>
    );
  }

  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="الدعم الفني للشكاوى والاستفسارات عبر واتساب"
      title="الدعم الفني للشكاوى والاستفسارات عبر واتساب"
      className={
        full
          ? 'inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-[#25D366]/25 transition hover:scale-105 hover:bg-[#20BD5A] hover:shadow-xl hover:shadow-[#25D366]/30 active:scale-95'
          : 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90'
      }
    >
      <MessageCircle className={full ? 'h-6 w-6' : 'h-5 w-5'} strokeWidth={2.2} />
      <span className={full ? 'sr-only' : undefined}>الدعم الفني للشكاوى والاستفسارات</span>
    </a>
  );
}

function SupportFooter() {
  return (
    <footer className="px-6 pb-6">
      <div className="mx-auto max-w-xl text-center">
        <WhatsAppSupportButton context="استفسار عام" full />
        <p className="mt-3 text-xs text-slate-400">
          بتعبئة هذا الشكل فأنت تتعهد بالالتزام بالشروط المتفق عليها بين الطرفين، وتُعد مخالفتها سبباً لفتح نزاع يبت فيه الإدارة.
        </p>
      </div>
    </footer>
  );
}

/* ---------------- shared bits ---------------- */

function StatusBadge({ status }: { status: GuaranteeStatus }) {
  const map: Record<GuaranteeStatus, { cls: string; icon: typeof Clock }> = {
    active: { cls: 'bg-amber-50 text-amber-700 ring-amber-200', icon: Clock },
    completed: { cls: 'bg-green-50 text-green-700 ring-green-200', icon: CheckCircle2 },
    disputed: { cls: 'bg-gray-100 text-red-700 ring-gray-200', icon: AlertTriangle },
  };
  const { cls, icon: Icon } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>
      <Icon className="h-3.5 w-3.5" />
      {STATUS_LABEL[status]}
    </span>
  );
}

function PaymentDot({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, string> = {
    unpaid: 'bg-slate-300',
    paid: 'bg-amber-400',
    verified: 'bg-sky-500',
    released: 'bg-green-600',
    refunded: 'bg-gray-400',
  };
  return (
    <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
      <span className={`h-2 w-2 rounded-full ${map[status]}`} />
      {PAYMENT_LABEL[status]}
    </span>
  );
}

const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-1 focus:ring-brand';

const loginInputCls =
  'w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2.5 text-sm text-slate-900 outline-none transition bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20';

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <span className="text-slate-400">{icon}</span>
        {label}
      </span>
      {children}
    </label>
  );
}

function Overlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="absolute inset-0 anim-fade-in" onClick={onClose} aria-hidden />
      <div className="anim-scale-in relative w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 max-h-[92vh] overflow-y-auto">
        {children}
      </div>
    </div>
  );
}
