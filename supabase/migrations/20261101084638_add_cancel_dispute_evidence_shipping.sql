/*
# Add cancellation, dispute, shipping, and evidence support to guarantees

1. Modified Tables
- `guarantees`
  - ADD `shipping_status` (text, default 'pending') — حالة الشحن: 'pending' (لم يُشحن), 'shipped' (تم الشحن), 'received' (تم الاستلام). يحدد ما إذا كان يمكن للطرفين الإلغاء.
  - ADD `shipped_at` (timestamptz, nullable) — وقت تأكيد البائع للشحن.
  - ADD `received_at` (timestamptz, nullable) — وقت تأكيد المشتري للاستلام.
  - ADD `cancelled_by` (text, nullable) — 'buyer' أو 'seller' — من ألغى العملية.
  - ADD `cancelled_at` (timestamptz, nullable) — وقت الإلغاء.
  - ADD `dispute_status` (text, nullable) — حالة النزاع: 'open' (مفتوح، بانتظار الأدلة), 'resolved' (أغلقه المدير). null يعني لا نزاع.
  - ADD `dispute_opened_at` (timestamptz, nullable) — وقت فتح النزاع.
  - ADD `dispute_deadline` (timestamptz, nullable) — الموعد النهائي لرفع الأدلة.
  - ADD `dispute_resolution` (text, nullable) — قرار المدير: 'refund_buyer' (استرداد كامل للمشتري), 'release_seller' (إتمام البيع للبائع), 'conditional_return' (مرتجع مشروط).
  - ADD `dispute_resolved_at` (timestamptz, nullable) — وقت صدور قرار المدير.
  - ADD `buyer_evidence` (text, nullable) — رابط/وصف فيديو فتح الصندوق الذي يرفعه المشتري.
  - ADD `buyer_evidence_at` (timestamptz, nullable) — وقت رفع المشتري للأدلة.
  - ADD `seller_evidence` (text, nullable) — رابط/وصف إيصال الشحن الذي يرفعه البائع.
  - ADD `seller_evidence_at` (timestamptz, nullable) — وقت رفع البائع للأدلة.
  - ADD `role_override` (text, nullable) — يتيح تخزين دور العارض يدوياً ('buyer'/'seller') للحالات الخاصة، لكن المنطق الأساسي يكتشف الدور تلقائياً.

2. Security
- لا تغييرات على سياسات RLS أو الصلاحيات الحالية. الجدول مفتوح للقراءة/الكتابة من anon و authenticated كما هو متفق عليه في التصميم الأصلي (لا يوجد Supabase Auth، الهوية الناعمة برقم الهاتف).
- الأعمدة الجديدة كلها nullable أو لها default آمن، فلا تفقد أي بيانات قائمة.

3. Notes
- `shipping_status` يبدأ بـ 'pending' للعمليات الجديدة. العمليات القديمة ستحصل على القيمة الافتراضية عند إضافة العمود.
- منطق الإلغاء: يُسمح للطرفين بالإلغاء طالما `shipping_status` ليس 'received' و `status` = 'active'.
- منطق النزاع: يُفتح تلقائياً عند انتهاء المدة (يحدّثه التطبيق) أو يدوياً من المدير. عند الفتح يُحدد `dispute_deadline` (افتراضياً 72 ساعة من الفتح).
- قرار المدير: ثلاثة خيارات فقط كما نصّ الطلب. التحديث يضبط `dispute_status` = 'resolved' و `dispute_resolved_at`.
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS shipping_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
  ADD COLUMN IF NOT EXISTS received_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispute_status text,
  ADD COLUMN IF NOT EXISTS dispute_opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispute_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS dispute_resolution text,
  ADD COLUMN IF NOT EXISTS dispute_resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS buyer_evidence text,
  ADD COLUMN IF NOT EXISTS buyer_evidence_at timestamptz,
  ADD COLUMN IF NOT EXISTS seller_evidence text,
  ADD COLUMN IF NOT EXISTS seller_evidence_at timestamptz,
  ADD COLUMN IF NOT EXISTS role_override text;