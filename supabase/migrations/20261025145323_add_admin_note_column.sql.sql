/*
# Add admin_note column for tracking admin decisions

## 1. Modified Tables
- `guarantees`
  - ADD `admin_note` (text, nullable) — ملاحظة يكتبها المدير عند اتخاذ قرار (تأكيد استلام، إيداع، إلغاء). تُحفظ مع الطابع الزمني الضمني عبر updated_at.
  - ADD `admin_action_at` (timestamptz, nullable) — وقت اتخاذ آخر قرار من المدير.
  - ADD `admin_action` (text, nullable) — نوع آخر قرار اتخذه المدير (released / refunded / cancelled).

## Notes
- جميع الأعمدة الجديدة اختيارية (nullable) للحفاظ على توافق السجلات السابقة.
- لا تغييرات على سياسات RLS أو الصلاحيات الحالية (التطبيق no-auth، anon يستطيع القراءة والكتابة).
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS admin_note text,
  ADD COLUMN IF NOT EXISTS admin_action_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_action text;
