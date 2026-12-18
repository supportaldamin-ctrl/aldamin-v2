/*
# Add item name + bank account fields for both parties

## 1. Modified Tables
- `guarantees`
  - ADD `item_name` (text, nullable) — اسم الشيء/السلعة الذي تقوم عليه عملية الضمان (مثلاً: شنطة). يحدده البائع عند الإنشاء.
  - ADD `seller_bank` (text, nullable) — اسم البنك الذي يفضله البائع لاستلام الأموال عند اكتمال العملية.
  - ADD `seller_bank_account` (text, nullable) — رقم حساب البائع في البنك المختار.
  - ADD `buyer_bank` (text, nullable) — اسم البنك الذي يفضله المشتري.
  - ADD `buyer_bank_account` (text, nullable) — رقم حساب المشتري في البنك المختار.

## Notes
- جميع الأعمدة الجديدة اختيارية (nullable) للحفاظ على توافق السجلات السابقة.
- قائمة البنوك المدعومة (الخرطوم، النيلين، النيل، فيصل، الإسلامي) تُدار في واجهة المستخدم فقط وليست قيد قاعدة البيانات.
- لا تغييرات على سياسات RLS أو الصلاحيات الحالية.
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS item_name text,
  ADD COLUMN IF NOT EXISTS seller_bank text,
  ADD COLUMN IF NOT EXISTS seller_bank_account text,
  ADD COLUMN IF NOT EXISTS buyer_bank text,
  ADD COLUMN IF NOT EXISTS buyer_bank_account text;
