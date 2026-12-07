#!/usr/bin/env node
/**
 * تطبيق سياسات عزل البيانات (RLS) على قاعدة PostgreSQL.
 *
 *   node scripts/apply-rls.mjs            # تحقق فقط: ينفّذ كل شيء ثم يتراجع (rollback)
 *   node scripts/apply-rls.mjs --apply    # تطبيق فعلي (ينشئ الدور والسياسات)
 *
 * يحتاج DATABASE_URL لمستخدم يملك صلاحية إنشاء أدوار (postgres في Supabase).
 * بعد التطبيق: بدّل DATABASE_URL في التطبيق إلى دور investnow_app مع كلمة مرور قوية،
 * وإلا فpostgres يتجاوز RLS ولا يتغيّر شيء.
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const APPLY = process.argv.includes('--apply');
const password = process.env.RLS_APP_PASSWORD;
const sqlPath = new URL('../prisma/rls/001_tenant_isolation.sql', import.meta.url);

if (APPLY && (!password || password.length < 24)) {
  console.error('RLS_APP_PASSWORD مطلوب (24 حرفًا على الأقل) قبل التطبيق الفعلي.');
  process.exit(1);
}

let sql = await readFile(sqlPath, 'utf8');
sql = sql.replace("'CHANGE_ME_BEFORE_APPLY'", `'${(password ?? 'dry-run-password').replace(/'/g, "''")}'`);
// نزيل الالتزام من الملف ونتحكم به في السكربت: تحقق ⇒ تراجع، تطبيق ⇒ التزام
sql = sql.replace(/\bCOMMIT;\s*$/, '');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL غير مضبوط.');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log(APPLY ? '→ تطبيق RLS…' : '→ تحقق فقط (سيُتراجع عن كل شيء)…');
  await client.query(sql);

  // نقرأ المالكين قبل تبنّي الدور المقيّد (بعدها لا نرى إلا ما تسمح به السياسة)
  const owners = await client.query('SELECT DISTINCT "ownerId" AS id FROM "Application" WHERE "ownerId" IS NOT NULL LIMIT 2');
  const users = owners.rows;

  // اختبار السلوك داخل نفس المعاملة (الدور الجديد مرئي داخلها)
  await client.query('SET LOCAL ROLE investnow_app');

  const counts = [];
  for (const [label, uid, role] of [
    ['بلا سياق', null, null],
    ['مالك أول', users[0]?.id ?? 'none', 'ANALYST'],
    ['مالك ثانٍ', users[1]?.id ?? 'none', 'ANALYST'],
    ['مراجع', users[0]?.id ?? 'none', 'REVIEWER'],
  ]) {
    if (uid) {
      await client.query('SELECT set_config($1, $2, true)', ['app.user_id', uid]);
      await client.query('SELECT set_config($1, $2, true)', ['app.role', role]);
    }
    const a = await client.query('SELECT count(*)::int AS n FROM "Application"');
    const v = await client.query('SELECT count(*)::int AS n FROM "Valuation"');
    counts.push(`${label}: طلبات=${a.rows[0].n} تقييمات=${v.rows[0].n}`);
  }
  await client.query(APPLY ? 'COMMIT' : 'ROLLBACK');

  console.log(counts.join('\n'));
  console.log(APPLY ? '✔ طُبّق RLS. تذكّر تبديل DATABASE_URL إلى دور investnow_app.' : '✔ السكربت صالح (لم يُطبَّق شيء).');
} catch (e) {
  try { await client.query('ROLLBACK'); } catch {}
  console.error('✖ فشل:', e.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
