/*
# Add creator_role column to guarantees

1. Modified Tables
- `guarantees`
  - ADD `creator_role` (text, default 'seller', NOT NULL) — دور منشئ العملية: 'seller' (البائع أنشأها) أو 'buyer' (المشتري أنشأها). يُستخدم لعرض العملية في التبويب المناسب (بيعي/شرائي).

2. Security
- لا تغييرات على سياسات RLS أو الصلاحيات.

3. Notes
- القيمة الافتراضية 'seller' لضمان أن العمليات القائمة تظهر في تبويب البيع كما كان.
- العمليات الجديدة التي ينشئها المشتري ستحدد creator_role = 'buyer' وتظهر في تبويب الشراء.
*/

ALTER TABLE guarantees
  ADD COLUMN IF NOT EXISTS creator_role text NOT NULL DEFAULT 'seller';