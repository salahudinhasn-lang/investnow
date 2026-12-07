-- ============================================================================
-- عزل البيانات على مستوى قاعدة البيانات (Row Level Security)
-- InvestNow — طبقة دفاع ثانية بعد العزل على مستوى التطبيق.
--
-- كيف تعمل:
--   * التطبيق يفتح معاملة ويضبط هوية الطلب:
--       SET LOCAL app.user_id = '<معرّف المستخدم>';
--       SET LOCAL app.role    = '<الدور>';
--   * أي استعلام بلا سياق (نسي المطوّر ضبطه) يعيد صفر صفوف بدل تسريب بيانات.
--
-- مهم: دور postgres في Supabase لا يخضع لـRLS بنفس صرامة دور عادي، والطريقة
-- المضمونة هي أن يتصل التطبيق بدور investnow_app (غير مالك، بلا BYPASSRLS).
--
-- التشغيل: node scripts/apply-rls.mjs --apply
-- ============================================================================

BEGIN;

-- 1) دور تشغيل محدود (least privilege): لا يملك الجداول ولا يتجاوز RLS
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'investnow_app') THEN
    CREATE ROLE investnow_app LOGIN PASSWORD 'CHANGE_ME_BEFORE_APPLY';
  END IF;
END $do$;

-- يسمح للمستخدم الإداري بتبنّي الدور داخل المعاملة لاختبار السياسات
DO $do$
BEGIN
  EXECUTE format('GRANT investnow_app TO %I', current_user);
END $do$;

GRANT CONNECT ON DATABASE postgres TO investnow_app;
GRANT USAGE ON SCHEMA public TO investnow_app;

-- صلاحيات الجداول الحالية (بيانات فقط: لا DDL)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO investnow_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO investnow_app;

-- الجداول التي تُنشأ لاحقًا تأخذ نفس الصلاحيات تلقائيًا
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO investnow_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO investnow_app;

-- 2) دوال مساعدة لقراءة السياق بأمان (NULL إن لم يُضبط)
CREATE OR REPLACE FUNCTION app_current_user() RETURNS text
  LANGUAGE sql STABLE AS $fn$ SELECT nullif(current_setting('app.user_id', true), '') $fn$;

CREATE OR REPLACE FUNCTION app_current_role() RETURNS text
  LANGUAGE sql STABLE AS $fn$ SELECT nullif(current_setting('app.role', true), '') $fn$;

-- الأدوار الرقابية ترى كل الطلبات (نفس منطق src/lib/authz.ts)
CREATE OR REPLACE FUNCTION app_is_supervisory() RETURNS boolean
  LANGUAGE sql STABLE AS $fn$
    SELECT coalesce(app_current_role() IN ('REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'), false)
  $fn$;

-- 3) تفعيل RLS على جداول الملكية
ALTER TABLE "Application"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Application"        FORCE ROW LEVEL SECURITY;
ALTER TABLE "Valuation"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Valuation"          FORCE ROW LEVEL SECURITY;
ALTER TABLE "ValuationDocument"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ValuationDocument"  FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog"           FORCE ROW LEVEL SECURITY;

-- 4) السياسات: المالك يرى/يعدّل صفوفه، والرقابي يرى الكل
DROP POLICY IF EXISTS app_application_owner ON "Application";
CREATE POLICY app_application_owner ON "Application"
  USING ("ownerId" = app_current_user() OR app_is_supervisory())
  WITH CHECK ("ownerId" = app_current_user() OR app_is_supervisory());

DROP POLICY IF EXISTS app_valuation_owner ON "Valuation";
CREATE POLICY app_valuation_owner ON "Valuation"
  USING ("ownerId" = app_current_user() OR app_is_supervisory())
  WITH CHECK ("ownerId" = app_current_user() OR app_is_supervisory());

DROP POLICY IF EXISTS app_document_owner ON "ValuationDocument";
CREATE POLICY app_document_owner ON "ValuationDocument"
  USING (
    app_is_supervisory()
    OR EXISTS (SELECT 1 FROM "Valuation" v WHERE v.id = "ValuationDocument"."valuationId" AND v."ownerId" = app_current_user())
  )
  WITH CHECK (
    app_is_supervisory()
    OR EXISTS (SELECT 1 FROM "Valuation" v WHERE v.id = "ValuationDocument"."valuationId" AND v."ownerId" = app_current_user())
  );

-- سجل التدقيق: قراءة للمدقق ومدير السياسة فقط، والكتابة تُشترط وجود سياق
DROP POLICY IF EXISTS app_audit_read ON "AuditLog";
CREATE POLICY app_audit_read ON "AuditLog"
  USING (app_current_role() IN ('AUDITOR', 'POLICY_MANAGER'));

DROP POLICY IF EXISTS app_audit_write ON "AuditLog";
CREATE POLICY app_audit_write ON "AuditLog"
  FOR INSERT WITH CHECK (app_current_user() IS NOT NULL);
