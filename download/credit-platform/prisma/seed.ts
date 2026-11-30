/**
 * seed القاعدة: يحمّل reference_data.json (الأسئلة/الخيارات/المؤشرات/جداول الدرجات/القطاعات/
 * المستندات/معاملات المراحل/السياسة الافتراضية) + قرارات التحسين والمعلّقة + مستخدمو الأدوار
 * + الحالة الذهبية (demo) كطلب جاهز.
 * التشغيل: npm run db:seed
 */
import { PrismaClient } from '@prisma/client';
import { scryptSync, randomBytes } from 'crypto';

const prisma = new PrismaClient();

// تحميل ملفات البيانات عبر محرك القراءة نفسه (يحول الحقول إلى نماذج المحرك)
const { loadAll, referenceWithVariant, defaultSectorRefs } = require('../src/lib/engine/defaults');

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

async function main() {
  const all = loadAll();
  const ref = referenceWithVariant('policy_aligned');
  console.log('— تحميل البيانات المرجعية —');

  // الأسئلة والخيارات ومعاملات المراحل
  for (const q of ref.questions) {
    await prisma.question.upsert({
      where: { id: q.id },
      create: {
        id: q.id, section: q.section, text: q.question, weight: q.weight,
        care: q.care, stop: q.stop, sectorRef: q.sectorRef, stageRef: q.stageRef,
        volatility: q.volatility, evidence: q.evidence,
      },
      update: {},
    });
    const set = ref.options[String(q.id)] ?? [];
    await prisma.questionOption.deleteMany({ where: { questionId: q.id } });
    for (const o of set) {
      await prisma.questionOption.create({
        data: { questionId: q.id, grade: o.grade, label: o.label, desc: o.desc },
      });
    }
    const coeff = (all.defaultPolicy.stageCoeffs as Record<string, { nascent: number; growth: number; mature: number }>)[String(q.id)];
    await prisma.stageCoeff.upsert({
      where: { questionId: q.id },
      create: { questionId: q.id, nascent: coeff?.nascent ?? 1, growth: coeff?.growth ?? 1, mature: coeff?.mature ?? 1 },
      update: { nascent: coeff?.nascent ?? 1, growth: coeff?.growth ?? 1, mature: coeff?.mature ?? 1 },
    });
  }
  console.log('الأسئلة:', ref.questions.length, '| الخيارات:', (Object.values(ref.options) as { grade: number; label: string }[][]).reduce((a: number, b) => a + b.length, 0));

  // المؤشرات الـ19 × 2
  for (const scope of ['hist', 'forecast'] as const) {
    for (const d of ref.indicators[scope]) {
      await prisma.indicator.upsert({
        where: { id: d.id },
        create: { id: d.id, scope, key: d.key, name: d.name, weight: d.weight, importance: d.importance, sectorRef: d.sectorRef, stageRef: d.stageRef, volatility: d.volatility, evidence: d.evidence },
        update: {},
      });
    }
  }
  console.log('المؤشرات:', ref.indicators.hist.length + ref.indicators.forecast.length);

  // جداول الدرجات (النسختين)
  const raw = all.raw;
  for (const [scope, variant, rows] of [
    ['hist', 'policy_aligned', raw.demo.tables.hist_policy_aligned],
    ['hist', 'original', raw.demo.tables.hist_original],
    ['forecast', 'policy_aligned', raw.demo.tables.forecast_policy_aligned],
    ['forecast', 'original', raw.demo.tables.forecast_original],
  ] as const) {
    for (const r of rows) {
      await prisma.scoreTable.upsert({
        where: { scope_variant_rowIndex: { scope, variant, rowIndex: r.index } },
        create: { scope, variant, rowIndex: r.index, name: r.name, direction: r.direction, cutsJson: JSON.stringify(r.cuts) },
        update: { name: r.name, direction: r.direction, cutsJson: JSON.stringify(r.cuts) },
      });
    }
  }
  console.log('جداول الدرجات:', await prisma.scoreTable.count());

  // المستندات الـ72
  for (const d of ref.documents) {
    await prisma.documentDef.upsert({
      where: { name: d.name },
      create: { name: d.name, linksJson: JSON.stringify(d.links) },
      update: { linksJson: JSON.stringify(d.links) },
    });
  }
  console.log('المستندات:', ref.documents.length);

  // المراجع القطاعية (قيم أولية للاختبار — قابلة للتحرير)
  for (const r of defaultSectorRefs()) {
    await prisma.sectorReference.upsert({
      where: { sector_indicatorKey: { sector: r.sector, indicatorKey: r.indicatorKey } },
      create: { sector: r.sector, indicatorKey: r.indicatorKey, sectorValue: r.sectorValue, marketValue: r.marketValue, note: r.note },
      update: { sectorValue: r.sectorValue, marketValue: r.marketValue, note: r.note },
    });
  }
  console.log('المراجع القطاعية:', await prisma.sectorReference.count());

  // السياسة الافتراضية: إصدار 1 بحالة «معتمد مؤقتًا» (بانتظار اعتماد عبد المجيد النهائي — المرحلة 5)
  const policyCount = await prisma.policyVersion.count();
  if (policyCount === 0) {
    await prisma.policyVersion.create({
      data: {
        version: 1,
        status: 'معتمد مؤقتًا',
        settingsJson: JSON.stringify(all.defaultPolicy),
        notes: 'القيم الافتراضية من reference_data.json → policy وجداول المنهجية (3.3 و7.1 و8.4). جميع الحدود الموسومة [معتمد مؤقتًا]/[مقترح] بانتظار اعتماد عبد المجيد النهائي (المرحلة 5).',
      },
    });
  }

  // قرارات التحسين (21) والقرارات المعلّقة — تُحفظ كإصدار معلّق للعرض (القسم 13: لا تُخفى)
  const pendingVersion = await prisma.policyVersion.findFirst({ where: { status: 'معلّق' } });
  if (!pendingVersion) {
    await prisma.policyVersion.create({
      data: {
        version: 0,
        status: 'معلّق',
        settingsJson: JSON.stringify({ improvements: all.improvements, pending: all.pending }),
        notes: 'قرارات التحسين المنفّذة (21) والقرارات المعلّقة (القسم 13) — للعرض لا للتشغيل.',
      },
    });
  }

  // مستخدمو الأدوار الخمسة
  const users: { email: string; name: string; role: 'ANALYST' | 'REVIEWER' | 'COMMITTEE' | 'POLICY_MANAGER' | 'AUDITOR' }[] = [
    { email: 'analyst@demo.sa', name: 'محلل الائتمان', role: 'ANALYST' },
    { email: 'reviewer@demo.sa', name: 'المراجع', role: 'REVIEWER' },
    { email: 'committee@demo.sa', name: 'لجنة الائتمان', role: 'COMMITTEE' },
    { email: 'policy@demo.sa', name: 'مدير السياسة', role: 'POLICY_MANAGER' },
    { email: 'auditor@demo.sa', name: 'المدقق', role: 'AUDITOR' },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      create: { ...u, passwordHash: hashPassword('demo1234') },
      update: {},
    });
  }
  console.log('المستخدمون:', users.length, '(كلمة المرور demo1234)');

  // الحالة الذهبية كطلب جاهز
  const demoCompany = all.demo.company as Record<string, unknown>;
  const company = await prisma.company.upsert({
    where: { id: 'demo-company' },
    create: {
      id: 'demo-company',
      name: String(demoCompany.name), commercialRegister: String(demoCompany.commercial_register),
      sector: String(demoCompany.sector), stageMethod: 'يدوي', stageManual: String(demoCompany.stage_manual ?? 'نمو'),
      goingConcernDoubt: String(demoCompany.going_concern_doubt ?? 'لا') as string,
      defaultProbability: (demoCompany.default_probability as number | null) ?? null,
      topCustomer: demoCompany.top_customer as number, top3Customers: demoCompany.top3_customers as number,
      topSupplier: demoCompany.top_supplier as number,
      ltmRevenue: demoCompany.ltm_revenue as number, ltmPrevRevenue: demoCompany.ltm_prev_revenue as number,
    },
    update: {},
  });

  const app = await prisma.application.upsert({
    where: { code: 'DEMO-001' },
    create: {
      companyId: company.id, code: 'DEMO-001',
      type: String(demoCompany.request_type), amount: demoCompany.amount as number,
      tenorMonths: demoCompany.tenor_months as number, uses: String(demoCompany.uses ?? ''),
      collateralType: String(demoCompany.collateral_type ?? ''), collateralValue: (demoCompany.collateral_value as number) ?? null,
      financingInForecast: false, status: 'قيد الإدخال',
    },
    update: {},
  });

  const FIELDS = ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt'];
  for (const [kind, group] of [['تاريخية', all.demo.hist], ['توقعات', all.demo.forecast]] as const) {
    for (const [label, st] of Object.entries(group) as [string, Record<string, unknown>][]) {
      const fields: Record<string, number | null> = {};
      for (const f of FIELDS) fields[f] = typeof st[f] === 'number' ? st[f] as number : null;
      await prisma.financialStatement.upsert({
        where: { applicationId_kind_year: { applicationId: app.id, kind, year: Number(st.year) } },
        create: { applicationId: app.id, kind, year: Number(st.year), label, sourceType: String(st.type), fields: JSON.stringify(fields) },
        update: { fields: JSON.stringify(fields), sourceType: String(st.type ?? '') },
      });
    }
  }

  const justifications: Record<number, string> = {
    24: 'استخدام النقد منتظم وخطة الاستخدام موثقة مع خطط تدفق نقدي معتمدة',
    46: 'درجة الولاء مقاسة بمؤشرات احتفاظ دورية رغم غياب نظام متقدم',
  };
  for (const [qid, a] of Object.entries(all.demo.answers) as [string, { answer: string; applicable: string; verification: string }][]) {
    await prisma.questionAnswer.upsert({
      where: { applicationId_questionId: { applicationId: app.id, questionId: Number(qid) } },
      create: {
        applicationId: app.id, questionId: Number(qid), answer: a.answer,
        applicable: a.applicable === 'منطبق', verification: a.verification,
        justification: justifications[Number(qid)] ?? null,
      },
      update: { answer: a.answer, applicable: a.applicable === 'منطبق', verification: a.verification },
    });
  }

  for (const [name, status] of Object.entries(all.demo.documentStates) as [string, string][]) {
    if (!(await prisma.documentDef.findUnique({ where: { name } }))) continue;
    await prisma.documentState.upsert({
      where: { applicationId_name: { applicationId: app.id, name } },
      create: { applicationId: app.id, name, status, receivedAt: status === 'مستلم' ? new Date() : null },
      update: { status },
    });
  }
  // الأعمار المغلقة للحالة الذهبية
  for (const kind of ['مدينة', 'دائنة', 'مخزون']) {
    await prisma.agingReport.upsert({
      where: { applicationId_kind: { applicationId: app.id, kind } },
      create: {
        applicationId: app.id, kind, requested: true, status: 'مغلق', closedAt: new Date(),
        reportRef: 'تقرير الأعمار المعتمد', matchApproval: 'معتمد', qualityResult: 'سليم', reviewer: 'المراجع',
      },
      update: { requested: true, status: 'مغلق', closedAt: new Date(), qualityResult: 'سليم' },
    });
  }

  console.log('الحالة الذهبية جاهزة كطلب DEMO-001');
  console.log('اكتمل التحميل بنجاح.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
