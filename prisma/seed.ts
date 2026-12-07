/**
 * seed القاعدة: يحمّل reference_data.json (الأسئلة/الخيارات/المؤشرات/جداول الدرجات/القطاعات/
 * المستندات/معاملات المراحل/السياسة الافتراضية) + قرارات التحسين والمعلّقة + مستخدمو الأدوار
 * + الحالة الذهبية (demo) كطلب جاهز.
 * التشغيل: npm run db:seed
 */
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' }) });

// محرك المنصة نفسه — قرارات الديمو تُحسب بمحسوبات المحرك الحقيقية لا قيمًا جامدة
const { loadAll, referenceWithVariant, defaultSectorRefs } = require('../src/lib/engine/defaults');
const { buildEngineInput } = require('../src/lib/mapping');
const { runEngine } = require('../src/lib/engine/engine');

function hashPassword(pw: string): string {
  return 'bcrypt$' + bcrypt.hashSync(pw, 12);
}

/** توليد قرار حقيقي عبر المحرك وتسجيله (كما يفعل مسار /run) — يعيد المستوى والدرجة */
async function generateDecision(applicationId: string, byId: string) {
  const input = await buildEngineInput(applicationId);
  if (!input) throw new Error(`الطلب ${applicationId} غير موجود`);
  const output = runEngine(input);
  const active = await prisma.policyVersion.findFirst({ where: { status: { in: ['معتمد رسميًا', 'معتمد مؤقتًا'] } }, orderBy: { version: 'desc' } });
  // البذر idempotent: قرار واحد فقط لكل طلب ديمو (يُستبدل عند كل إعادة بذر)
  await prisma.decision.deleteMany({ where: { applicationId } });
  await prisma.decision.create({
    data: {
      applicationId,
      policyVersionId: active?.id ?? null,
      level: output.decision.level,
      recommendation: output.decision.recommendation,
      score: output.decision.score,
      scoreLabel: output.decision.scoreLabel,
      reasonsJson: JSON.stringify(output.decision.reasons),
      intermediatesJson: JSON.stringify({ ...output, checks: output.checks, gates: output.gates.filter((g: { triggered: boolean }) => g.triggered) }),
      engineVersion: output.engineVersion,
      byId,
    },
  });
  await prisma.application.update({
    where: { id: applicationId },
    data: { status: output.decision.blockedBy.length === 0 ? 'محسوم' : 'قيد الإدخال' },
  });
  await prisma.gateCheck.deleteMany({ where: { applicationId } });
  for (const g of output.gates.filter((x: { triggered: boolean; origin: string }) => x.triggered || x.origin === 'يدوي')) {
    await prisma.gateCheck.create({
      data: {
        applicationId, gateKey: g.key, category: g.category, title: g.title,
        origin: g.origin, kind: g.kind, result: g.triggered ? 'مشتغل' : 'سليم', by: 'البذر',
      },
    });
  }
  return output;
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

  // مستخدمو الأدوار الخمسة + حسابات الديمو الثلاثة (فارغ / قبول / رفض)
  const users: { email: string; name: string; role: 'ANALYST' | 'REVIEWER' | 'COMMITTEE' | 'POLICY_MANAGER' | 'AUDITOR' }[] = [
    { email: 'analyst@demo.sa', name: 'محلل الائتمان', role: 'ANALYST' },
    { email: 'reviewer@demo.sa', name: 'المراجع', role: 'REVIEWER' },
    { email: 'committee@demo.sa', name: 'لجنة الائتمان', role: 'COMMITTEE' },
    { email: 'policy@demo.sa', name: 'مدير السياسة', role: 'POLICY_MANAGER' },
    { email: 'auditor@demo.sa', name: 'المدقق', role: 'AUDITOR' },
    { email: 'empty@demo.sa', name: 'محلل — حساب فارغ', role: 'ANALYST' },
    { email: 'accept@demo.sa', name: 'محلل — طلب مقبول', role: 'ANALYST' },
    { email: 'reject@demo.sa', name: 'محلل — طلب مرفوض', role: 'ANALYST' },
  ];
  const uid: Record<string, string> = {};
  for (const u of users) {
    const row = await prisma.user.upsert({
      where: { email: u.email },
      create: { ...u, passwordHash: hashPassword('demo1234') },
      update: {},
    });
    uid[u.email] = row.id;
  }
  console.log('المستخدمون:', users.length, '(كلمة المرور demo1234) — حسابات الديمو: empty@ / accept@ / reject@demo.sa');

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
      companyId: company.id, code: 'DEMO-001', ownerId: uid['accept@demo.sa'],
      type: String(demoCompany.request_type), amount: demoCompany.amount as number,
      tenorMonths: demoCompany.tenor_months as number, uses: String(demoCompany.uses ?? ''),
      collateralType: String(demoCompany.collateral_type ?? ''), collateralValue: (demoCompany.collateral_value as number) ?? null,
      financingInForecast: false, status: 'قيد الإدخال',
    },
    update: { ownerId: uid['accept@demo.sa'] },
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
  const out1 = await generateDecision(app.id, uid['accept@demo.sa']);
  console.log('DEMO-001 (قبول):', out1.decision.level, '| الدرجة:', out1.decision.score?.toFixed(2), '|', out1.decision.scoreLabel);

  // ===== الديمو 2: رفض — بيانات متدهورة وإجابات ضعيفة (درجات 1-2) بلا بوابات يدوية =====
  const answers2: Record<string, { answer: string; applicable: string; verification: string }> = {};
  for (const [qid, a] of Object.entries(all.demo.answers) as [string, { answer: string; applicable: string; verification: string }][]) {
    answers2[qid] = { ...a };
  }
  // نصوص حرفية من خيارات الأسئلة نفسها (درجات 1-3) — إدارة ضعيفة، لا تأمين، تركّز عملاء، سجل ائتماني متأخر.
  // البند 6 بدرجة 3 (حد العناية) لا درجة 1 (عمود الإيقاف) حتى يأتي الرفض من البوابات المالية في القوائم.
  const weakAnswers: Record<string, string> = {
    '4': 'ضعف واضح — الفريق الحالي لم يسبق له إدارة نطاق مشابه',
    '5': 'نعم — الفريق يعتمد على فرد واحد بشكل كبير',
    '6': 'مسك دفاتر أساسي؛ سجلات غير منتظمة؛ الاستعانة بمساعدة خارجية بشكل متقطع',
    '20': 'أكبر عميل يمثل أكثر من 80% من الإيرادات',
    '22': 'لا يوجد تأمين تشغيلي أو تغطية مخاطر',
    '23': 'شديدة الحساسية للعوامل الاقتصادية أو السياسية أو السوقية',
    '47': 'لا — لا توجد عقود ملزمة مع الشركاء الرئيسيين',
    '24': 'غير منتظم — لا توجد خطة استخدام موثقة',
    '46': 'لم تُقس — لا يوجد مؤشرات احتفاظ',
    '55': 'تجاوزات عرضية وتأخيرات في السداد',
    '56': 'نشاطات متعددة الجوانب تتطلب رقابة ائتمانية مشددة',
  };
  for (const [qid, ans] of Object.entries(weakAnswers)) {
    if (answers2[qid]) answers2[qid] = { ...answers2[qid], answer: ans };
  }
  // تبريرات البنود H/M الضعيفة (استكمال نصي حتى لا يتحول الطلب إلى «استكمال البيانات» لو زالت بوابات الإيقاف)
  const justifications2: Record<number, string> = {
    4: 'الفريق محدود الخبرة في إدارة نطاق التوسع؛ عُيِّن مستشار تشغيلي بدوام جزئي في الربع الثالث 2025.',
    5: 'الاعتماد على المدير العام واضح؛ بدأ نقل صلاحيات المشتريات والتحصيل إلى مديري الإدارات خلال 2025.',
    6: 'مسك دفاتر أساسي بإشراف محاسب خارجي؛ خطة لاستحداث قسم مالي عند استقرار التدفق النقدي.',
    20: 'أكبر عميل يمثل 85% من الإيرادات؛ مفاوضات جارية مع ثلاثة عملاء جدد لتخفيف التركّز.',
    22: 'لا يوجد تأمين تشغيلي؛ موازنة 2026 تخصص بندًا للتأمين على المخزون والمركبات.',
    23: 'حساسية عالية لتقلبات الأسعار والطلب؛ لا توجد عقود تسعير طويلة الأجل.',
    47: 'لا توجد عقود ملزمة مع الشركاء الرئيسيين؛ العلاقات تعاقدية بالأمر الشرائي فقط.',
    24: 'استخدامات التمويل غير موثقة في خطة رسمية؛ المطلوب يموّل رأس مال عامل وسداد تسهيلات قصيرة الأجل.',
    46: 'لا تُقاس مؤشرات الاحتفاظ بالعملاء؛ بدأ تسجيل أعمار العملاء في نظام البيع منذ 2025.',
    55: 'تجاوزات عرضية وتأخيرات في السداد خلال 2024–2025 بلغت 45 يومًا؛ سُوِّت جميعها.',
    56: 'نشاطات متعددة الجوانب (جملة وتوزيع ووكالة) تتطلب رقابة ائتمانية مشددة.',
  };

  // بيانات الشركة المرفوضة مطابقة لقوائمها: LTM = إيراد آخر سنة (62M) والسنة السابقة 70M
  const rejectedCompanyData = {
    name: 'شركة المعدات المتقدمة للتجارة', commercialRegister: '1010555544',
    sector: 'تجارة الجملة', stageMethod: 'يدوي', stageManual: 'نمو',
    goingConcernDoubt: 'نعم', defaultProbability: 0.12,
    topCustomer: 0.85, top3Customers: 0.95, topSupplier: 0.6,
    ltmRevenue: 62_000_000, ltmPrevRevenue: 70_000_000,
  };
  const rejectedCompany = await prisma.company.upsert({
    where: { id: 'demo-company-reject' },
    create: { id: 'demo-company-reject', ...rejectedCompanyData },
    update: { ...rejectedCompanyData },
  });

  const app2 = await prisma.application.upsert({
    where: { code: 'DEMO-002' },
    create: {
      companyId: rejectedCompany.id, code: 'DEMO-002', ownerId: uid['reject@demo.sa'],
      type: 'تمويل دين', amount: 25_000_000, tenorMonths: 60, uses: 'تمويل رأس المال العامل وإعادة جدولة التسهيلات قصيرة الأجل',
      collateralType: 'رهن عقاري', collateralValue: 35_000_000, financingInForecast: false, status: 'قيد الإدخال',
    },
    update: { ownerId: uid['reject@demo.sa'], companyId: rejectedCompany.id, uses: 'تمويل رأس المال العامل وإعادة جدولة التسهيلات قصيرة الأجل', status: 'قيد الإدخال' },
  });

  // قوائم DEMO-002 مولَّدة بواسطة scripts/design_reject_demo.py (متوازنة: ميزانية ≤10، نقد ≤1%، ربح ≤2%):
  // إيراد متراجع 80→62 مليون تاريخيًا، خسائر متتالية من 2024، تدفق تشغيلي سالب 2024–2028،
  // DSCR 1.15→0.28→−0.05، دين قصير الأجل متصاعد 28→44 مليون، ملكية موجبة تتآكل 28→12 مليون
  const rejectStatements = require('../data/demo_reject_statements.json') as { kind: string; year: number; label: string; fields: Record<string, number> }[];
  for (const { kind, year, label, fields } of rejectStatements) {
    await prisma.financialStatement.upsert({
      where: { applicationId_kind_year: { applicationId: app2.id, kind, year } },
      create: { applicationId: app2.id, kind, year, label, sourceType: kind === 'تاريخية' ? 'مدققة' : 'إدارة', fields: JSON.stringify(fields) },
      update: { fields: JSON.stringify(fields) },
    });
  }

  for (const [qid, a] of Object.entries(answers2)) {
    await prisma.questionAnswer.upsert({
      where: { applicationId_questionId: { applicationId: app2.id, questionId: Number(qid) } },
      create: {
        applicationId: app2.id, questionId: Number(qid), answer: a.answer,
        applicable: a.applicable === 'منطبق', verification: a.verification,
        justification: justifications2[Number(qid)] ?? null,
      },
      update: { answer: a.answer, applicable: a.applicable === 'منطبق', verification: a.verification, justification: justifications2[Number(qid)] ?? null },
    });
  }

  // مستندات الرفض: نفس حزمة الحالة الذهبية (مستلمة) حتى يكون الرفض ماليًا لا نقصًا في المستندات
  for (const [name, status] of Object.entries(all.demo.documentStates) as [string, string][]) {
    if (!(await prisma.documentDef.findUnique({ where: { name } }))) continue;
    await prisma.documentState.upsert({
      where: { applicationId_name: { applicationId: app2.id, name } },
      create: { applicationId: app2.id, name, status, receivedAt: status === 'مستلم' ? new Date() : null },
      update: { status },
    });
  }
  for (const kind of ['مدينة', 'دائنة', 'مخزون']) {
    await prisma.agingReport.upsert({
      where: { applicationId_kind: { applicationId: app2.id, kind } },
      create: {
        applicationId: app2.id, kind, requested: true, status: 'مغلق', closedAt: new Date(),
        reportRef: 'تقرير الأعمار المعتمد', matchApproval: 'معتمد', qualityResult: 'سليم', reviewer: 'المراجع',
      },
      update: { requested: true, status: 'مغلق', closedAt: new Date(), qualityResult: 'سليم' },
    });
  }
  const out2 = await generateDecision(app2.id, uid['reject@demo.sa']);
  console.log('DEMO-002 (رفض):', out2.decision.level, '| الدرجة:', out2.decision.score?.toFixed(2), '|', out2.decision.scoreLabel);
  if (!String(out2.decision.level).includes('رفض')) {
    console.warn('تنبيه: قرار DEMO-002 ليس «رفضًا» — راجع البيانات');
  }

  console.log('اكتمل التحميل بنجاح.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
