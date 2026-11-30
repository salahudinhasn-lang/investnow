import {
  ActivationRow, ApplicationData, CheckResult, EngineInput, PolicyBundle, Statement, AxisWeights,
} from './types';
import { balanceDiff, cashFlowImplied, netProfit, declaredProfit } from './indicators';
import { determineStage } from './stage';

/**
 * فحوصات السلامة — القسم 11 حرفيًا. كل فحص: شدة (إيقاف/تنبيه/استكمال) ونتيجة وتفصيل.
 * لا يُصدر قرار عند فحص إيقاف فاشل أو فحص ناقص أو فحص يدوي معلّق.
 */
export function runChecks(input: EngineInput, axisWeightsByStage: Record<'ناشئة' | 'نمو' | 'ناضجة', AxisWeights>, activation: ActivationRow[], autoStage: string, manualStage: string | null): CheckResult[] {
  const checks: CheckResult[] = [];
  const p: PolicyBundle = input.policy;
  const add = (key: string, name: string, severity: CheckResult['severity'], passed: boolean, detail: string, pending = false) =>
    checks.push({ key, name, severity, passed, detail, pending });

  // مجموع أوزان المحاور لكل مرحلة = 100%
  for (const stage of ['ناشئة', 'نمو', 'ناضجة'] as const) {
    const w = axisWeightsByStage[stage];
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    add(`axes_sum_${stage}`, `مجموع أوزان المحاور (${stage}) = 100%`, 'إيقاف', Math.abs(sum - 1) < 1e-9, `المجموع ${(sum * 100).toFixed(2)}%`);
  }
  // مجموع أوزان المؤشرات التاريخية والمتوقعة = 100%
  const sumHist = input.reference.indicators.hist.reduce((a, d) => a + d.weight, 0);
  const sumFc = input.reference.indicators.forecast.reduce((a, d) => a + d.weight, 0);
  add('ind_hist_sum', 'مجموع أوزان المؤشرات التاريخية = 100%', 'إيقاف', Math.abs(sumHist - 1) < 1e-9, `المجموع ${(sumHist * 100).toFixed(2)}%`);
  add('ind_fc_sum', 'مجموع أوزان المؤشرات المتوقعة = 100%', 'إيقاف', Math.abs(sumFc - 1) < 1e-9, `المجموع ${(sumFc * 100).toFixed(2)}%`);
  // مجموع أوزان كل محور نوعي = 100%
  for (const section of ['الإدارة', 'أداء الشركة', 'التاريخ الائتماني', 'القانوني والنظامي']) {
    const sum = input.reference.questions.filter((q) => q.section === section).reduce((a, q) => a + q.weight, 0);
    add(`qsum_${section}`, `مجموع أوزان محور «${section}» = 100%`, 'إيقاف', Math.abs(sum - 1) < 1e-9, `المجموع ${(sum * 100).toFixed(2)}%`);
  }
  // فرق الميزانية ≤ الحد (لكل سنة)
  let worstBal = 0, worstBalYear = 0;
  for (const s of [...input.hist, ...input.forecast]) {
    const d = balanceDiff(s);
    if (Math.abs(d) > Math.abs(worstBal)) { worstBal = d; worstBalYear = s.year; }
  }
  add('balance', `فرق الميزانية (أصول − خصوم − ملكية) ≤ ${p.proforma.baltol} ريال`, 'إيقاف', Math.abs(worstBal) <= p.proforma.baltol, `أسوأ فرق ${worstBal.toLocaleString('ar-SA')} ريال (سنة ${worstBalYear})`);
  // وزن التاريخي > وزن المستقبلي في تحديد المرحلة
  add('stage_weights', 'وزن التاريخي > وزن المستقبلي في تحديد المرحلة', 'إيقاف',
    p.stage.histWeight > p.stage.forecastWeight,
    `التاريخي ${(p.stage.histWeight * 100).toFixed(0)}% مقابل المستقبلي ${(p.stage.forecastWeight * 100).toFixed(0)}%`);
  // لكل محور نوعي سؤال فعّال على الأقل
  for (const section of ['الإدارة', 'أداء الشركة', 'التاريخ الائتماني', 'القانوني والنظامي']) {
    const activeCount = activation.filter((r) => r.section === section && r.active && r.weight > 0).length;
    add(`axis_active_${section}`, `محور «${section}» فيه سؤال فعّال على الأقل`, 'إيقاف', activeCount > 0, `الأسئلة الفعّالة ${activeCount}`);
  }
  // سنوات تاريخية ≥ 1
  add('hist_years', 'سنوات تاريخية ≥ 1', 'إيقاف', input.hist.length >= 1, `عدد السنوات ${input.hist.length}`);

  // مطابقة النقد ضمن 1% من الإيراد (تنبيه) — تُتخطى السنة الأولى بلا سابقة
  const cashIssues: string[] = [];
  for (let i = 1; i < input.hist.length; i++) {
    const s = input.hist[i], prev = input.hist[i - 1];
    const implied = cashFlowImplied(s);
    const actual = (s.cash ?? 0) - (prev.cash ?? 0);
    const rev = s.rev ?? 0;
    if (rev > 0 && Math.abs(implied - actual) / rev > p.proforma.cashtol) {
      cashIssues.push(`سنة ${s.year}: محسوب ${implied.toFixed(0)} مقابل فعلي ${actual.toFixed(0)}`);
    }
  }
  for (let i = 1; i < input.forecast.length; i++) {
    const s = input.forecast[i], prev = input.forecast[i - 1];
    const implied = cashFlowImplied(s);
    const actual = (s.cash ?? 0) - (prev.cash ?? 0);
    const rev = s.rev ?? 0;
    if (rev > 0 && Math.abs(implied - actual) / rev > p.proforma.cashtol) {
      cashIssues.push(`توقع ${s.year}: محسوب ${implied.toFixed(0)} مقابل فعلي ${actual.toFixed(0)}`);
    }
  }
  add('cash_match', `مطابقة النقد ضمن ${(p.proforma.cashtol * 100).toFixed(0)}% من الإيراد`, 'تنبيه', cashIssues.length === 0, cashIssues.join('؛ ') || 'مطابقة سليمة');

  // مطابقة صافي الربح المحسوب مع المعلن (تنبيه)
  const npIssues: string[] = [];
  for (const arr of [input.hist, input.forecast]) {
    for (let i = 1; i < arr.length; i++) {
      const s = arr[i], prev = arr[i - 1];
      const computed = netProfit(s);
      const declared = declaredProfit(s, prev);
      const rev = s.rev ?? 0;
      if (declared !== null && rev > 0 && Math.abs(computed - declared) / rev > p.gates.npTol) {
        npIssues.push(`سنة ${s.year}: محسوب ${computed.toFixed(0)} مقابل من حقوق الملكية ${declared.toFixed(0)}`);
      }
    }
  }
  add('np_match', 'مطابقة صافي الربح المحسوب مع المعلن', 'تنبيه', npIssues.length === 0, npIssues.join('؛ ') || 'مطابقة سليمة');

  // فرق إيراد LTM عن آخر سنة ≤ الحد
  const ltm = input.company.ltmRevenue;
  const lastRev = input.hist.length ? (input.hist[input.hist.length - 1].rev ?? 0) : 0;
  add('ltm', `فرق إيراد LTM عن آخر سنة ≤ ${(p.proforma.ltmTol * 100).toFixed(0)}%`, 'تنبيه',
    ltm === null || lastRev === 0 || Math.abs(ltm - lastRev) / lastRev <= p.proforma.ltmTol,
    ltm === null ? 'لا يوجد LTM' : `LTM ${ltm.toLocaleString('ar-SA')} مقابل آخر سنة ${lastRev.toLocaleString('ar-SA')}`);

  // أعلى نمو متوقع ≤ الحد
  let maxFcGrowth = 0;
  for (let i = 1; i < input.forecast.length; i++) {
    const r1 = input.forecast[i - 1].rev ?? 0, r2 = input.forecast[i].rev ?? 0;
    if (r1 > 0) maxFcGrowth = Math.max(maxFcGrowth, r2 / r1 - 1);
  }
  add('fc_growth_max', `أعلى نمو متوقع ≤ ${(p.proforma.growthMax * 100).toFixed(0)}%`, 'تنبيه', maxFcGrowth <= p.proforma.growthMax, `أعلى نمو ${(maxFcGrowth * 100).toFixed(1)}%`);

  // اتساق التوقعات: نمو متوقع > 25% مع انخفاض مصاريف > 5 نقاط أو تحسن هامش إجمالي > 5 نقاط
  const consistency: string[] = [];
  for (let i = 1; i < input.forecast.length; i++) {
    const s1 = input.forecast[i - 1], s2 = input.forecast[i];
    const rev1 = s1.rev ?? 0, rev2 = s2.rev ?? 0;
    const g1 = s1.sga ?? 0, g2 = s2.sga ?? 0;
    if (rev1 > 0 && rev2 > 0 && rev2 / rev1 - 1 > p.forecast.gapCare) {
      const e1 = g1 / rev1, e2 = g2 / rev2;
      if (e1 - e2 > 0.05) consistency.push(`سنة ${s2.year}: نمو > ${(p.forecast.gapCare * 100).toFixed(0)}% مع انخفاض مصاريف ${((e1 - e2) * 100).toFixed(1)} نقطة`);
      const m1 = (rev1 - (s1.cogs ?? 0)) / rev1, m2 = (rev2 - (s2.cogs ?? 0)) / rev2;
      if (m2 - m1 > 0.05) consistency.push(`سنة ${s2.year}: تحسن هامش إجمالي ${((m2 - m1) * 100).toFixed(1)} نقطة`);
    }
  }
  add('fc_consistency', 'اتساق التوقعات (نمو مع مصاريف/هوامش)', 'تنبيه', consistency.length === 0, consistency.join('؛ ') || 'متسق');

  // حقول إلزامية: السجل 10 أرقام، القطاع، أوجه الاستخدام، نوع الطلب والمدة
  const missing: string[] = [];
  if (!/^\d{10}$/.test(input.company.commercialRegister || '')) missing.push('السجل التجاري (10 أرقام)');
  if (!input.company.sector) missing.push('القطاع');
  if (!input.application.uses) missing.push('أوجه الاستخدام');
  if (!input.application.type) missing.push('نوع الطلب');
  if (!input.application.tenorMonths) missing.push('المدة');
  add('required_fields', 'حقول إلزامية مكتملة (سجل/قطاع/استخدام/نوع/مدة)', 'استكمال', missing.length === 0, missing.join('؛ ') || 'مكتملة');

  // اتساق إدراج التمويل المطلوب في التوقعات (تنبيه)
  const newDebtSum = input.forecast.reduce((a, s) => a + (s.newdebt ?? 0), 0);
  const finInc = input.application.financingInForecast;
  add('fin_forecast', 'اتساق إدراج التمويل المطلوب في التوقعات', 'تنبيه',
    !finInc || newDebtSum >= (input.application.amount ?? 0),
    finInc ? `إجمالي الاقتراض الجديد بالتوقعات ${newDebtSum.toLocaleString('ar-SA')} مقابل المبلغ المطلوب ${(input.application.amount ?? 0).toLocaleString('ar-SA')}` : 'التمويل غير مدرج في التوقعات');

  // أكبر وزن منفرد ≤ الحد ونسبة المؤشرات المشبعة ≤ الحد (تنبيه)
  const allWeights = [...input.reference.indicators.hist.map((d) => d.weight), ...input.reference.indicators.forecast.map((d) => d.weight), ...input.reference.questions.map((q) => q.weight)];
  const maxW = Math.max(...allWeights);
  add('max_weight', `أكبر وزن منفرد ≤ ${(p.proforma.concW * 100).toFixed(0)}%`, 'تنبيه', maxW <= p.proforma.concW, `أكبر وزن ${(maxW * 100).toFixed(1)}%`);
  void p.proforma.satThr; // نسبة التشبع تُحسب في لوحة النتائج من الدرجات النهائية

  // أسئلة منطبقة بلا إجابة + تبريرات H/M ناقصة (استكمال)
  const noAnswer = activation.filter((r) => r.active && r.weight > 0 && r.applicable && !r.answered).map((r) => r.questionId);
  const noJust = activation.filter((r) => r.justificationMissing).map((r) => r.questionId);
  add('answers_complete', 'أسئلة منطبقة بلا إجابة', 'استكمال', noAnswer.length === 0, noAnswer.length ? `البنود: ${noAnswer.join('، ')}` : 'مكتملة');
  add('justifications', 'تبريرات بنود H/M ناقصة', 'استكمال', noJust.length === 0, noJust.length ? `البنود: ${noJust.join('، ')}` : 'مكتملة');

  // المرحلة الآلية تطابق اليدوية (تنبيه)
  add('stage_match', 'المرحلة الآلية تطابق اليدوية', 'تنبيه', manualStage === null || manualStage === autoStage, manualStage ? `آلي: ${autoStage} / يدوي: ${manualStage}` : 'لا يدوية');

  // فحوص يدوية معلّقة تمنع القرار
  for (const pending of input.application.pendingManualChecks) {
    add(`pending_${pending}`, `فحص يدوي معلّق: ${pending}`, 'استكمال', false, 'يجب إنجازه قبل إصدار القرار', true);
  }

  return checks;
}

/** هل يمنع هذا الطقم من الفحوصات إصدار القرار؟ */
export function checksBlockDecision(checks: CheckResult[]): string[] {
  const blockers: string[] = [];
  for (const c of checks) {
    if (c.pending && !c.passed) blockers.push(`فحص يدوي معلّق: ${c.name}`);
    else if (c.severity === 'إيقاف' && !c.passed) blockers.push(`فحص إيقاف فاشل: ${c.name}`);
    else if (c.severity === 'استكمال' && !c.passed) blockers.push(`استكمال مطلوب: ${c.name} (${c.detail})`);
  }
  return blockers;
}
