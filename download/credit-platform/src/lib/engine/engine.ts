import {
  ActivationRow, AnswerRow, AXIS_KEYS, AxisKey, AxisResult, AxisWeights, DecisionOut, EngineInput,
  EngineOutput, ForecastIndicatorScore, HistIndicatorScore, Reason, Stage,
} from './types';
import { computeIndicatorsPerYear, weightedForecastValue, PerYear } from './indicators';
import { determineStage, axisWeightsForStage } from './stage';
import { activateQuestions, sectorCoefficients, docVerificationForItem } from './questions';
import { scoreHistIndicators } from './hist-score';
import { optimismGap, scoreOneForecastIndicator, applyConfidenceAndFinal } from './forecast-score';
import { computeProforma, applyProformaMinimum } from './proforma';
import { histAxisScore, forecastAxisScore, qualitativeAxisScores, totalScore, applyHaltCap } from './axis-score';
import { noGoGates, haltGates, careGates, indicatorCareStatus, GatesContext } from './gates';
import { runChecks, checksBlockDecision } from './checks';
import { evaluateAgingTriggers } from './aging';
import { decide, collectReasons } from './decision';
import { gradeFromCuts, TABLE_ROW_BY_KEY } from './tables';

export const ENGINE_VERSION = '1.0.0';

/**
 * تشغيل المحرك الكامل — بالترتيب الوثّقي:
 * (أ) 19 مؤشرًا لكل سنة → (ب) المرحلة → (ج) أوزان المحاور → (د) تفعيل الأسئلة وإعادة التوزيع →
 * (هـ) الدرجات التاريخية → (و) المتوقعة → (ز) بعد التمويل → (ح) القطاع → (ط) المحاور →
 * (ي) البوابات → (ك) هرم القرار → (ل) الفحوصات.
 * كل المخرجات الوسيطة تُعاد للتتبع على الواجهة.
 */
export function runEngine(input: EngineInput): EngineOutput {
  const policy = input.policy;
  const reference = input.reference;
  const notes: string[] = [];

  // (أ) المؤشرات لكل سنة
  const histPerYear = computeIndicatorsPerYear(input.hist);
  const forecastPerYear = computeIndicatorsPerYear(input.forecast);

  // (ب) المرحلة
  const histRevs = input.hist.map((s) => s.rev ?? 0);
  const fcRevs = input.forecast.map((s) => s.rev ?? 0);
  const stage = determineStage(input.company, histRevs, fcRevs, policy);
  const stageNow: Stage = stage.stage;

  // (ج) أوزان المحاور
  const weights = axisWeightsForStage(stageNow, policy) as Record<AxisKey, number>;

  // (ح) معاملات القطاع (تُحسب مرة وتُطبق داخل الدرجات)
  const { coefficients: sectorCoefs, notes: sectorNotes } = sectorCoefficients(input.company.sector, input.sectorRefs, policy);

  // تفعيل الأسئلة (د) + معاملات التحقق من المستندات للأسئلة
  const { rows: activation, excluded } = activateQuestions(stageNow, reference, input.answers, policy, reference.documents, input.documents);

  // معاملات التحقق من المستندات للمؤشرات المالية (ربط المستندات [معتمد])
  // معاملات التحقق من المستندات للمؤشرات المالية (ربط المستندات [معتمد])
  // خريطتان منفصلتان لأن مفاتيح مؤشرات التاريخ والمتوقّع تتطابق (CAGR...).
  const docVerHist: Record<string, number> = {};
  const docVerFc: Record<string, number> = {};
  for (const d of reference.indicators.hist) {
    docVerHist[d.key] = docVerificationForItem({ kind: 'h', id: d.id }, reference.documents, input.documents, policy.proforma.docLinkMode);
  }
  for (const d of reference.indicators.forecast) {
    docVerFc[d.key] = docVerificationForItem({ kind: 'f', id: d.id }, reference.documents, input.documents, policy.proforma.docLinkMode);
  }

  // الأعمار المشروطة (7.1): أيام الذمم والمخزون ودورة النقد لا تُحتسب متحققة إلا بإغلاق الطلب
  const agingOut = evaluateAgingTriggers(input.hist, input.application.amount, input.company.topCustomer, input.company.topSupplier, input.agings, policy.agingTriggers, {});
  const agingVerified = (kind: 'مدينة' | 'دائنة' | 'مخزون'): boolean => {
    const a = agingOut.find((x) => x.kind === kind);
    return !a || !a.triggered || a.closed;
  };
  if (!agingVerified('مدينة')) docVerHist['AR'] = 0;
  if (!agingVerified('مخزون')) docVerHist['INV'] = 0;
  if (!agingVerified('دائنة')) docVerHist['AP'] = 0;
  if (!agingVerified('مدينة') || !agingVerified('مخزون') || !agingVerified('دائنة')) {
    docVerHist['CCC'] = 0;
    docVerFc['CCC'] = 0;
    docVerFc['AR'] = 0;
    docVerFc['INV'] = 0;
    docVerFc['AP'] = 0;
  }

  // (هـ) الدرجات التاريخية
  const histScores: HistIndicatorScore[] = scoreHistIndicators(
    reference.indicators.hist, histPerYear, input.hist, reference.tables.hist, policy, sectorCoefs, docVerHist,
  );

  // درجات المرجع للمتوقع = الدرجة النهائية للمؤشر التاريخي المقابل
  const refGradeByKey: Record<string, number | null> = {};
  for (const s of histScores) refGradeByKey[s.key] = s.finalGrade;
  const hasHistory = histScores.some((s) => s.finalGrade !== null);

  // (و) المؤشرات المتوقعة + فجوة التفاؤل ومعامل الثقة
  const forecastScores: ForecastIndicatorScore[] = reference.indicators.forecast.map((d) =>
    scoreOneForecastIndicator(d, forecastPerYear[d.key] ?? [], reference.tables.forecast, reference.tables.hist, refGradeByKey[d.key] ?? null, hasHistory, policy, sectorCoefs[d.key] ?? 1, docVerFc[d.key] ?? 1),
  );
  const fcSalesGrowth = weightedForecastValue(forecastPerYear['SalesGrowth'] ?? [], policy.forecast.weights);
  const fcNpm = weightedForecastValue(forecastPerYear['NPM'] ?? [], policy.forecast.weights);
  const histSalesGrowth = lastOf(histPerYear['SalesGrowth']);
  const histNpm = histBaseline(histPerYear['NPM'], policy);
  const gap = optimismGap(fcSalesGrowth, histSalesGrowth, fcNpm, histNpm);
  applyConfidenceAndFinal(forecastScores, gap, hasHistory, policy);

  // (ز) ما بعد التمويل وقاعدة الأدنى
  const lastHist = input.hist[input.hist.length - 1];
  const proforma = computeProforma(lastHist, input.application.amount, input.application.tenorMonths, input.application.type, reference.tables.hist, policy);
  applyProformaMinimum(histScores, proforma);

  // تدهور حديث في مؤشرات H/M: درجة آخر سنة أضعف من سابقتها بدرجتين (من الإعدادات)
  const deteriorated: string[] = [];
  for (const s of histScores) {
    if (!s.importance) continue;
    const vals = (histPerYear[s.key] ?? []).map((v) => v.value).filter((v): v is number => v !== null);
    if (vals.length < 2) continue;
    const row = reference.tables.hist.rows.find((r) => r.name === TABLE_ROW_BY_KEY[s.key]);
    if (!row || row.direction === null) continue;
    const gLast = gradeFromCuts(vals[vals.length - 1], row.cuts, row.direction, sectorCoefs[s.key] ?? 1);
    const gPrev = gradeFromCuts(vals[vals.length - 2], row.cuts, row.direction, sectorCoefs[s.key] ?? 1);
    if (gLast !== null && gPrev !== null && gPrev - gLast >= policy.proforma.detGap) deteriorated.push(s.key);
  }

  // حالة العناية من الدرجة الخام (6.1) — للمؤشرات التاريخية، والمتوقع أقصاه عناية
  const careReasons: Reason[] = [];
  for (const s of histScores) {
    const st = indicatorCareStatus(s.key, s.rawGrade, s.baseline, s.weight, policy);
    s.careStatus = st.status;
    if (st.status) {
      careReasons.push({
        key: `care_ind_${s.key}`,
        title: `عناية: مؤشر ${s.name} (الدرجة الخام ${s.rawGrade})`,
        detail: `الوزن ${(s.weight * 100).toFixed(1)}% — التصعيد ${st.escalatesToCommittee ? 'للجنة' : 'تحليل أعمق'}`,
        impact: st.escalatesToCommittee ? 640 : 520,
        source: 'مؤشر', sourceId: `م:${s.id}`, itemNo: String(s.id),
        action: st.escalatesToCommittee ? 'مراجعة لجنة الائتمان' : 'تحليل أعمق مطلوب',
        level: st.escalatesToCommittee ? 6 : 7,
      });
    }
  }
  for (const s of forecastScores) {
    const st = indicatorCareStatus(s.key, s.rawGrade, s.baseline, s.weight, policy);
    if (st.status || s.rawGrade !== null && indicatorStopForForecast(s.key, s.rawGrade, s.baseline, policy)) {
      s.careStatus = 'عناية';
      careReasons.push({
        key: `care_find_${s.key}`,
        title: `عناية: مؤشر متوقع ${s.name} (الدرجة الخام ${s.rawGrade})`,
        detail: 'المالي المتوقع أقصى مستوى له عناية (لا إيقاف) لأنه تقديري',
        impact: 620, source: 'مؤشر', sourceId: `م:${s.id}`, itemNo: String(s.id),
        action: 'مراجعة لجنة الائتمان', level: 6,
      });
    }
  }

  // (ط) درجات المحاور والتغطية
  const axes: AxisResult[] = [
    histAxisScore(histScores, weights, policy),
    forecastAxisScore(forecastScores, weights, policy),
    ...qualitativeAxisScores(activation, weights),
  ];
  const total = totalScore(axes);

  // (ي) البوابات
  const gradeOf = new Map<number, number | null>();
  const careOf = new Map<number, number>();
  const stopOf = new Map<number, number>();
  for (const q of reference.questions) {
    const r = activation.find((x) => x.questionId === q.id);
    gradeOf.set(q.id, r && r.answered ? r.grade : null);
    careOf.set(q.id, q.care);
    stopOf.set(q.id, q.stop);
  }
  // عناية الأسئلة من عمود «عناية» في المصفوفة: درجة ≤ الحد ⇒ لجنة (عناية إضافية)
  const questionCareReasons: Reason[] = [];
  for (const r of activation) {
    if (!r.active || !r.answered || r.grade === null || r.verification <= 0) continue;
    const care = careOf.get(r.questionId) ?? 0;
    if (care > 0 && r.grade <= care) {
      questionCareReasons.push({
        key: `care_q${r.questionId}`,
        title: `عناية: بند ${r.questionId} بدرجة ${r.grade} ≤ ${care}`,
        detail: reference.questions.find((q) => q.id === r.questionId)?.question ?? '',
        impact: 620, source: 'سؤال', sourceId: `س:${r.questionId}`, itemNo: String(r.questionId),
        action: 'مراجعة لجنة الائتمان', level: 6,
      });
    }
  }
  const gctx: GatesContext = {
    policy, company: input.company, application: input.application,
    questions: reference.questions, gradeOf, careOf, stopOf,
    histScores, forecastScores, hist: input.hist, forecast: input.forecast,
    pfValues: { dscr: proforma.values.dscr, icr: proforma.values.icr },
    deteriorated, optimismGap: gap,
  };
  const noGo = noGoGates(gctx);
  const halt = haltGates(gctx);
  const care = careGates(gctx);

  // (ل) الفحوصات
  const axesByStage: Record<Stage, AxisWeights> = {
    'ناشئة': policy.axes.nascent, 'نمو': policy.axes.growth, 'ناضجة': policy.axes.mature,
  };
  const manualStage = input.company.stageMethod === 'يدوي' ? input.company.stageManual : null;
  const checks = runChecks(input, axesByStage, activation, stageNow, manualStage);
  const blockers = checksBlockDecision(checks);

  // الأعمار غير المغلقة تمنع القرار
  for (const a of agingOut) {
    if (a.triggered && !a.closed) blockers.push(`طلب أعمار ${a.kind} غير مكتمل`);
  }
  // تغطية المستندات
  const docTotal = reference.documents.length;
  const docReceived = reference.documents.filter((d) => {
    const st = input.documents[d.name];
    return st === 'مستلم' || st === 'جزئي';
  }).length;
  if (docTotal > 0 && docReceived / docTotal < policy.gates.minDoc) {
    blockers.push(`تغطية المستندات ${(100 * docReceived / docTotal).toFixed(1)}% أقل من الحد ${(policy.gates.minDoc * 100).toFixed(0)}%`);
  }
  // تغطية التحقق لكل محور + تغطية البيانات المالية
  const coverageViolations: string[] = [];
  const axisNoScore: string[] = [];
  for (const a of axes) {
    if (a.score === null) axisNoScore.push(a.name);
    if (a.verificationCoverage !== null && a.verificationCoverage < policy.gates.minCov) {
      coverageViolations.push(`تغطية تحقق «${a.name}» ${(a.verificationCoverage * 100).toFixed(1)}% < ${(policy.gates.minCov * 100).toFixed(0)}%`);
    }
    if (a.dataCoverage !== null && a.dataCoverage < policy.dataGap.minHist) {
      coverageViolations.push(`تغطية بيانات «${a.name}» ${(a.dataCoverage * 100).toFixed(1)}% < ${(policy.dataGap.minHist * 100).toFixed(0)}%`);
    }
  }

  // قاعدة H/M: أوزان بنود H/M دون الدرجة 5 (المحسوبة في الدرجة) مقابل الحد
  const pendingManual = input.application.pendingManualChecks;
  const pendingManualChecks = pendingManual.map((x) => `فحص يدوي معلّق: ${x}`);
  void pendingManualChecks;

  const hmItems: { weight: number; id: string; itemNo?: string }[] = [];
  for (const r of activation) {
    if (r.importance !== 'L' && r.answered && r.grade !== null && r.grade < policy.gates.hmGrade && r.verification > 0) {
      hmItems.push({ weight: r.effWeight ?? 0, id: `س:${r.questionId}`, itemNo: String(r.questionId) });
    }
  }
  for (const s of [...histScores, ...forecastScores]) {
    if (s.importance && s.finalGrade !== null && s.finalGrade < policy.gates.hmGrade && s.verification > 0) {
      hmItems.push({ weight: s.weight, id: `م:${s.id}`, itemNo: String(s.id) });
    }
  }
  const hmBasis = activation.filter((r) => r.active && r.weight > 0).reduce((a, r) => a + (r.effWeight ?? 0), 0)
    + reference.indicators.hist.reduce((a, d) => a + d.weight, 0)
    + reference.indicators.forecast.reduce((a, d) => a + d.weight, 0);
  const hmWeightBelow = hmBasis > 0 ? hmItems.reduce((a, x) => a + x.weight, 0) / hmBasis : 0;
  const hmTriggered = hmWeightBelow > policy.gates.hmWeight;
  const hmRule = { triggered: hmTriggered, weightBelow: hmWeightBelow, threshold: policy.gates.hmWeight, action: policy.gates.hmAction };
  const hmReasons: Reason[] = hmTriggered ? [{
    key: 'hm_rule', title: `قاعدة H/M: ${(hmWeightBelow * 100).toFixed(1)}% من الأوزان لبنود دون الدرجة ${policy.gates.hmGrade}`,
    detail: `البنود: ${hmItems.map((x) => x.id).join('، ')}`,
    impact: 780, source: 'سياسة', sourceId: 'ب:HM', action: policy.gates.hmAction, level: 4,
  }] : [];

  // الدرجة الكلية مع سقف الإيقاف النهائي
  const halted = halt.some((g) => g.triggered);
  const finalScore = halted ? applyHaltCap(total.score, policy) : total.score;

  // الرفض المباشر المشتغل
  const firedNoGo = noGo.filter((g) => g.triggered);
  const noGoReasons: Reason[] = firedNoGo.map((g) => ({
    key: g.key, title: `رفض مباشر: ${g.title}`,
    detail: g.origin === 'يدوي' ? 'بوابة التزام يدوية' : 'بوابة آلية من المصفوفة',
    impact: 850, source: 'بوابة', sourceId: g.sourceId ?? g.key, action: 'رفض الطلب فورًا', level: 2,
  }));
  const haltReasons: Reason[] = halt.filter((g) => g.triggered).map((g) => ({
    key: g.key, title: `إيقاف نهائي: ${g.title}`, detail: g.kind === 'مشتقة' ? 'بوابة مشتقة (تُعرض)' : 'بوابة مستقلة',
    impact: 800, source: 'بوابة', sourceId: g.sourceId ?? g.key, action: 'رفض — إيقاف نهائي وسقف الدرجة', level: 3,
  }));

  const decision = decide({
    score: finalScore,
    halted,
    noGo,
    checkBlockers: blockers,
    hm: hmRule,
    axisNoScore,
    coverageViolations,
    committeeReasons: collectReasons(questionCareReasons, careReasons.filter((r) => r.level === 6), care.gates.filter((g) => g.category === 'COMMITTEE' && g.triggered).map((g) => ({ key: g.key, title: g.title, detail: '', impact: 600, source: 'بوابة' as const, sourceId: g.sourceId ?? g.key, action: 'مراجعة لجنة الائتمان', level: 6 }))),
    deeperReasons: collectReasons(careReasons.filter((r) => r.level === 7), care.gates.filter((g) => g.category === 'DEEPER' && g.triggered).map((g) => ({ key: g.key, title: g.title, detail: '', impact: 500, source: 'بوابة' as const, sourceId: g.sourceId ?? g.key, action: 'تحليل أعمق مطلوب', level: 7 }))),
    conditionalReasons: collectReasons(care.gates.filter((g) => g.category === 'CONDITIONAL' && g.triggered).map((g) => ({ key: g.key, title: g.title, detail: '', impact: 450, source: 'بوابة' as const, sourceId: g.sourceId ?? g.key, action: 'قبول مشروط', level: 8 }))),
    pendingManualChecks: pendingManual,
    policy: { accept: policy.gates.accept, conditional: policy.gates.conditional },
  });

  const allReasons = collectReasons(noGoReasons, haltReasons, decision.reasons);
  const out: EngineOutput = {
    indicators: { histPerYear, forecastPerYear },
    stage,
    weights,
    activation,
    // الأسئلة الفعّالة للمرحلة (كل سؤال معامله > 0 بما فيها الوصفية بلا وزن)
    activeQuestionsCount: activation.filter((r) => r.activeCoeff > 0).length,
    excludedQuestions: excluded,
    histScores,
    forecastScores,
    proforma: { ...proforma, rate: policy.proforma.rate },
    sector: { applied: Object.keys(sectorCoefs).length > 0 && input.company.sector !== 'عام', sector: input.company.sector, coefficients: sectorCoefs, notes: sectorNotes },
    axes,
    totalScore: finalScore,
    gates: [...noGo, ...halt, ...care.gates],
    checks,
    reasons: allReasons,
    decision: { ...decision, reasons: allReasons.slice(0, 15) },
    hmRule,
    agingRequests: agingOut.map((a) => ({ kind: a.kind, triggered: a.triggered, triggerReasons: a.triggerReasons, closed: a.closed })),
    engineVersion: ENGINE_VERSION,
  };
  void notes;
  return out;
}

function lastOf(arr?: PerYear[]): number | null {
  if (!arr || arr.length === 0) return null;
  return arr[arr.length - 1].value;
}
function histBaseline(arr: PerYear[] | undefined, policy: import('./types').PolicyBundle): number | null {
  if (!arr || arr.length === 0) return null;
  const vals = arr.map((v) => v.value).filter((v): v is number => v !== null);
  const vp = policy.volatility;
  if (vals.length === 0) return null;
  if (vals.length >= 3) return vp.weights3[0] * vals[vals.length - 1] + vp.weights3[1] * vals[vals.length - 2] + vp.weights3[2] * vals[vals.length - 3];
  if (vals.length === 2) return vp.weights2[0] * vals[1] + vp.weights2[1] * vals[0];
  return vals[0];
}

/** الإيقاف للمتوقع يُنزل إلى عناية (المالي المتوقع أقصاه عناية) */
function indicatorStopForForecast(key: string, rawGrade: number | null, baseline: number | null, policy: import('./types').PolicyBundle): boolean {
  const ig = policy.indicatorGates[key];
  if (!ig || rawGrade === null || !ig.stop) return false;
  const rule = ig.stop;
  let triggered = false;
  if (rule.value !== undefined && baseline !== null) triggered = rule.gt ? baseline > rule.value : baseline < rule.value;
  if (!triggered && rule.grade !== undefined) triggered = rawGrade <= rule.grade;
  return triggered;
}
