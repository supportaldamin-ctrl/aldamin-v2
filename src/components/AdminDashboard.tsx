import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  clearSession,
  supabase,
  type Guarantee,
  type GuaranteeStatus,
  type Profile,
} from '@/lib/supabase';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';

interface AdminDashboardProps {
  onLogout: () => void;
}

type StatusFilter = 'all' | GuaranteeStatus;

const statusLabels: Record<GuaranteeStatus, string> = {
  active: 'قيد التنفيذ',
  completed: 'مكتملة',
  disputed: 'متنازع عليها',
};

const statusStyles: Record<GuaranteeStatus, string> = {
  active: 'bg-amber-50 text-amber-700 ring-amber-200',
  completed: 'bg-green-50 text-green-700 ring-green-200',
  disputed: 'bg-red-50 text-red-700 ring-red-200',
};

export default function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [guarantees, setGuarantees] = useState<Guarantee[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedGuarantee, setSelectedGuarantee] = useState<Guarantee | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function loadDashboard(showSpinner = true): Promise<void> {
    if (showSpinner) setRefreshing(true);
    setError(null);
    const [guaranteesResult, profilesResult] = await Promise.all([
      supabase.from('guarantees').select('*').order('created_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('id, email, phone, display_name, bank, bank_account, created_at')
        .order('created_at', { ascending: false }),
    ]);

    if (guaranteesResult.error || profilesResult.error) {
      console.error('admin dashboard load failed', guaranteesResult.error ?? profilesResult.error);
      setError('تعذّر تحميل بيانات لوحة التحكم. حاول مرة أخرى.');
    } else {
      setGuarantees((guaranteesResult.data ?? []) as Guarantee[]);
      setProfiles((profilesResult.data ?? []) as Profile[]);
    }
    setLoading(false);
    setRefreshing(false);
  }

  useEffect(() => {
    void loadDashboard(false);
    const channel = supabase
      .channel('admin-dashboard-guarantees')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guarantees' }, () => {
        void loadDashboard(false);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const counts = useMemo(() => ({
    total: guarantees.length,
    pending: guarantees.filter((item) => item.status === 'active').length,
    completed: guarantees.filter((item) => item.status === 'completed').length,
    disputed: guarantees.filter((item) => item.status === 'disputed').length,
  }), [guarantees]);

  const visibleGuarantees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return guarantees.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!normalizedQuery) return true;
      const searchable = [
        item.tx_number,
        item.item_name,
        item.seller_name,
        item.buyer_name,
        item.seller_phone,
        item.buyer_phone,
      ].filter(Boolean).join(' ').toLowerCase();
      return searchable.includes(normalizedQuery);
    });
  }, [filter, guarantees, query]);

  async function updateStatus(guarantee: Guarantee, status: GuaranteeStatus): Promise<void> {
    if (guarantee.status === status) return;
    setUpdatingId(guarantee.id);
    const { data, error: updateError } = await supabase
      .from('guarantees')
      .update({ status })
      .eq('id', guarantee.id)
      .select('*')
      .maybeSingle();

    if (updateError || !data) {
      console.error('admin guarantee status update failed', updateError);
      setToast('تعذّر تحديث حالة الصفقة. حاول مرة أخرى.');
    } else {
      const updated = data as Guarantee;
      setGuarantees((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSelectedGuarantee((current) => current?.id === updated.id ? updated : current);
      setToast('تم تحديث حالة الصفقة.');
    }
    setUpdatingId(null);
  }

  async function logout(): Promise<void> {
    clearSession();
    const { error: logoutError } = await supabase.auth.signOut();
    if (logoutError) console.error('admin logout failed', logoutError);
    onLogout();
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900 font-sans">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold">لوحة تحكم الضامن</h1>
              <p className="mt-0.5 text-xs text-slate-500">إدارة الصفقات والمستخدمين</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
          >
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryCard label="إجمالي الصفقات" value={counts.total} tone="slate" />
          <SummaryCard label="قيد الانتظار / المراجعة" value={counts.pending} tone="amber" />
          <SummaryCard label="المكتملة" value={counts.completed} tone="green" />
          <SummaryCard label="المتنازع عليها" value={counts.disputed} tone="red" />
        </section>

        {error && (
          <section role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => void loadDashboard()} className="shrink-0 rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white hover:bg-red-800">
              إعادة المحاولة
            </button>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="text-base font-bold">الصفقات</h2>
              <p className="mt-1 text-xs text-slate-500">عرض جميع عمليات الضمان وتحديث حالتها.</p>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              تحديث
            </button>
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              <FilterButton active={filter === 'all'} label="الكل" onClick={() => setFilter('all')} />
              <FilterButton active={filter === 'active'} label="قيد التنفيذ" onClick={() => setFilter('active')} />
              <FilterButton active={filter === 'completed'} label="مكتملة" onClick={() => setFilter('completed')} />
              <FilterButton active={filter === 'disputed'} label="متنازع عليها" onClick={() => setFilter('disputed')} />
            </div>
            <label className="relative block sm:w-72">
              <span className="sr-only">البحث في الصفقات</span>
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="رقم العملية أو الاسم"
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-3 pr-9 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </label>
          </div>

          {loading ? (
            <div className="flex items-center justify-center p-16"><Loader2 className="h-7 w-7 animate-spin text-slate-400" /></div>
          ) : visibleGuarantees.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">لا توجد صفقات مطابقة.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">العملية</th>
                    <th className="px-4 py-3 font-medium">الأطراف</th>
                    <th className="px-4 py-3 font-medium">المبلغ</th>
                    <th className="px-4 py-3 font-medium">الحالة</th>
                    <th className="px-4 py-3 font-medium">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleGuarantees.map((guarantee) => (
                    <tr key={guarantee.id} className="transition hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p dir="ltr" className="font-mono font-bold text-slate-800">#{guarantee.tx_number ?? '—'}</p>
                        <p className="mt-1 text-xs text-slate-500">{guarantee.item_name || 'عملية ضمان'}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{formatDate(guarantee.created_at)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs leading-6 text-slate-600">
                        <p>البائع: {guarantee.seller_name}</p>
                        <p>المشتري: {guarantee.buyer_name}</p>
                      </td>
                      <td className="px-4 py-3 font-bold text-green-700">{formatCurrency(Number(guarantee.amount))}</td>
                      <td className="px-4 py-3"><StatusBadge status={guarantee.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => setSelectedGuarantee(guarantee)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                            <Eye className="h-3.5 w-3.5" />
                            تفاصيل
                          </button>
                          <select
                            value={guarantee.status}
                            onChange={(event) => void updateStatus(guarantee, event.target.value as GuaranteeStatus)}
                            disabled={updatingId === guarantee.id}
                            aria-label={`تحديث حالة العملية ${guarantee.tx_number ?? ''}`}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-600 outline-none focus:border-slate-500 disabled:opacity-60"
                          >
                            <option value="active">قيد التنفيذ</option>
                            <option value="completed">مكتملة</option>
                            <option value="disputed">متنازع عليها</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-bold">المستخدمون</h2>
              <p className="mt-1 text-xs text-slate-500">بيانات الحسابات المسجلة في المنصة.</p>
            </div>
            <Users className="h-5 w-5 text-slate-400" />
          </div>
          {profiles.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">لا يوجد مستخدمون.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">الاسم</th>
                    <th className="px-4 py-3 font-medium">البريد الإلكتروني</th>
                    <th className="px-4 py-3 font-medium">الهاتف</th>
                    <th className="px-4 py-3 font-medium">تاريخ التسجيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((profile) => (
                    <tr key={profile.id}>
                      <td className="px-4 py-3 font-semibold text-slate-800">{profile.display_name || '—'}</td>
                      <td dir="ltr" className="px-4 py-3 text-left text-slate-600">{profile.email}</td>
                      <td dir="ltr" className="px-4 py-3 text-left text-slate-600">{profile.phone || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{profile.created_at ? formatDate(profile.created_at) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {selectedGuarantee && (
        <GuaranteeDetails guarantee={selectedGuarantee} onClose={() => setSelectedGuarantee(null)} />
      )}

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone: 'slate' | 'amber' | 'green' | 'red' }) {
  const colors: Record<typeof tone, string> = {
    slate: 'text-slate-800',
    amber: 'text-amber-600',
    green: 'text-green-600',
    red: 'text-red-600',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-extrabold ${colors[tone]}`}>{value}</p>
    </div>
  );
}

function FilterButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${active ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}>
      {label}
    </button>
  );
}

function StatusBadge({ status }: { status: GuaranteeStatus }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${statusStyles[status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabels[status]}</span>;
}

function GuaranteeDetails({ guarantee, onClose }: { guarantee: Guarantee; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <button type="button" onClick={onClose} aria-label="إغلاق التفاصيل" className="absolute inset-0 h-full w-full cursor-default" />
      <section role="dialog" aria-modal="true" aria-labelledby="admin-guarantee-details" className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><FileText className="h-5 w-5" /></div>
            <div>
              <h2 id="admin-guarantee-details" className="text-lg font-bold">تفاصيل الصفقة</h2>
              <p dir="ltr" className="mt-1 font-mono text-sm text-slate-500">#{guarantee.tx_number ?? '—'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <DetailItem label="السلعة" value={guarantee.item_name || 'عملية ضمان'} />
          <DetailItem label="المبلغ" value={formatCurrency(Number(guarantee.amount))} />
          <DetailItem label="البائع" value={guarantee.seller_name} />
          <DetailItem label="المشتري" value={guarantee.buyer_name} />
          <DetailItem label="حالة الصفقة" value={statusLabels[guarantee.status]} />
          <DetailItem label="حالة الدفع" value={guarantee.payment_status} />
          <DetailItem label="حالة التسليم" value={guarantee.shipping_status} />
          <DetailItem label="تاريخ الإنشاء" value={formatDateTime(guarantee.created_at)} />
          {guarantee.seller_phone && <DetailItem label="هاتف البائع" value={guarantee.seller_phone} />}
          {guarantee.buyer_phone && <DetailItem label="هاتف المشتري" value={guarantee.buyer_phone} />}
          {guarantee.payment_ref && <DetailItem label="مرجع الدفع" value={guarantee.payment_ref} />}
          {guarantee.admin_note && <DetailItem label="ملاحظة الإدارة" value={guarantee.admin_note} />}
        </div>
      </section>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words font-semibold text-slate-800">{value}</p></div>;
}
