import { AxisKey, AxisResult, ForecastIndicatorScore, HistIndicatorScore, ActivationRow, PolicyBundle } from './types';
import { AXIS_KEYS } from './types';

/**
 * درجة المحور والدرجة الكلية — القسم 6.5 حرفيًا:
 * درجة المحور = Σ(وزن × معامل التحقق × درجة) ÷ Σ(وزن × معامل التحقق) للبنود المجابة/المحتسبة.
 * «تغطية التحقق» = Σ وزن متحقق ÷ Σ وزن مجاب (الجزئي نصف وزن).
 * الدرجة الكلية = Σ(وزن المحور الفعال × درجة المحور) ÷ Σ أوزان المحاور ذات الدرجة.
 */
export const AXIS_NAMES: Record<AxisKey, string> = {
  hist: 'التحليل المالي التاريخي',
  fut: 'التحليل المالي المستقبلي',
  mgt: 'الإدارة',
  perf: 'أداء الشركة',
  cred: 'التاريخ الائتماني',
  leg: 'القانوني والنظامي',
};

const AXIS_OF_SECTION: Record<string, AxisKey> = {
  'الإدارة': 'mgt',
  'أداء الشركة': 'perf',
  'التاريخ الائتماني': 'cred',
  'القانوني والنظامي': 'leg',
};

export function histAxisScore(
  scores: HistIndicatorScore[], weights: Record<string, number>, policy: PolicyBundle,
): AxisResult {
  const totalW = scores.reduce((a, s) => a + s.weight, 0);
  let num = 0, verifNum = 0, computedW = 0;
  let scoredCount = 0;
  for (const s of scores) {
    if (s.finalGrade === null) continue; // نقص بيانات: آلية الإعدادات (إعادة توزيع = استبعاد)
    computedW += s.weight;
    if (!s.computed) continue;
    num += s.weight * s.verification * (s.finalGrade as number);
    verifNum += s.weight * s.verification;
    if (s.verification > 0 && s.finalGrade !== null) scoredCount++;
  }
  const score = verifNum > 0 ? num / verifNum : null;
  const dataCoverage = totalW > 0 ? computedW / totalW : null;
  const verifCoverage = computedW > 0 ? verifNum / computedW : null;
  return {
    key: 'hist', name: AXIS_NAMES.hist, weight: weights.hist,
    score, verificationCoverage: verifCoverage, dataCoverage,
    itemsCount: scores.length, scoredCount,
  };
}

export function forecastAxisScore(
  scores: ForecastIndicatorScore[], weights: Record<string, number>, policy: PolicyBundle,
): AxisResult {
  const totalW = scores.reduce((a, s) => a + s.weight, 0);
  let num = 0, verifNum = 0, computedW = 0;
  let scoredCount = 0;
  for (const s of scores) {
    if (s.finalGrade === null) continue;
    computedW += s.weight;
    num += s.weight * s.verification * (s.finalGrade as number);
    verifNum += s.weight * s.verification;
    if (s.verification > 0) scoredCount++;
  }
  const score = verifNum > 0 ? num / verifNum : null;
  const dataCoverage = totalW > 0 ? computedW / totalW : null;
  const verifCoverage = computedW > 0 ? verifNum / computedW : null;
  return {
    key: 'fut', name: AXIS_NAMES.fut, weight: weights.fut,
    score, verificationCoverage: verifCoverage, dataCoverage,
    itemsCount: scores.length, scoredCount,
  };
}

export function qualitativeAxisScores(
  activation: ActivationRow[], weights: Record<string, number>,
): AxisResult[] {
  const results: AxisResult[] = [];
  for (const key of ['mgt', 'perf', 'cred', 'leg'] as AxisKey[]) {
    const section = Object.entries(AXIS_OF_SECTION).find(([, k]) => k === key)?.[0] ?? '';
    const items = activation.filter((r) => r.section === section && r.active && r.weight > 0);
    const answered = items.filter((r) => r.answered);
    let num = 0, verifNum = 0, answeredW = 0;
    for (const r of answered) {
      if (r.grade === null) continue;
      answeredW += r.effWeight ?? 0;
      num += (r.effWeight ?? 0) * r.verification * r.grade;
      verifNum += (r.effWeight ?? 0) * r.verification;
    }
    const score = verifNum > 0 ? num / verifNum : null;
    const verifCoverage = answeredW > 0 ? verifNum / answeredW : null;
    results.push({
      key, name: AXIS_NAMES[key], weight: weights[key],
      score, verificationCoverage: verifCoverage, dataCoverage: null,
      itemsCount: items.length, scoredCount: answered.filter((r) => r.grade !== null && r.verification > 0).length,
    });
  }
  return results;
}

export function totalScore(axes: AxisResult[]): { score: number | null; sumW: number } {
  let num = 0, den = 0;
  for (const a of axes) {
    if (a.score === null || a.weight <= 0) continue;
    num += a.weight * a.score;
    den += a.weight;
  }
  return { score: den > 0 ? num / den : null, sumW: den };
}

/** تقييد الدرجة عند الإيقاف النهائي: min(الدرجة، الحد من الإعدادات) */
export function applyHaltCap(score: number | null, policy: PolicyBundle): number | null {
  if (score === null) return null;
  return Math.min(score, policy.gates.cap);
}
