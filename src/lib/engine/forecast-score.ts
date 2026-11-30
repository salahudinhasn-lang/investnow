import { ForecastIndicatorScore, IndicatorDef, PolicyBundle, ScoreTable } from './types';
import { effectiveYears, volatilityDiscount, volatilityMetric } from './volatility';
import { gradeForIndicator, TABLE_ROW_BY_KEY } from './tables';
import { PerYear, weightedForecastValue } from './indicators';

/**
 * المؤشر المتوقع — القسم 6.2 حرفيًا:
 * متوسط مرجّح لسنوات التوقع (الأولى أعلى وزنًا) + معامل الثقة حسب فجوة التفاؤل + خصم تذبذب اختياري.
 * الدرجة المعدلة: إذا كان الخام > درجة المرجع التاريخية: المرجع + (الخام − المرجع) × معامل الثقة، وإلا الخام؛
 * ثم ناقص خصم التذبذب؛ ثم حد أدنى 1. درجة المرجع بلا تاريخ = 3 (من الإعدادات).
 * المالي المتوقع أقصى مستوى له «عناية» (لا إيقاف) لأنه تقديري.
 */
export function optimismGap(
  forecastSalesGrowth: number | null,
  histSalesGrowth: number | null,
  forecastNpm: number | null,
  histNpm: number | null,
): number | null {
  const gaps: number[] = [];
  if (forecastSalesGrowth !== null && histSalesGrowth !== null) gaps.push(forecastSalesGrowth - histSalesGrowth);
  if (forecastNpm !== null && histNpm !== null) gaps.push(forecastNpm - histNpm);
  if (gaps.length === 0) return null;
  return Math.max(0, Math.max(...gaps));
}

export function confidenceCoefficient(gap: number | null, hasHistory: boolean, policy: PolicyBundle): number {
  if (!hasHistory || gap === null) return policy.forecast.noHistory;
  for (const t of policy.forecast.confidence) {
    if (gap <= t.upTo) return t.coeff;
  }
  return policy.forecast.confidenceDefault;
}

export function scoreOneForecastIndicator(
  d: IndicatorDef,
  values: PerYear[],
  table: ScoreTable,
  histTable: ScoreTable,
  referenceGrade: number | null,
  hasHistory: boolean,
  policy: PolicyBundle,
  sectorCoef: number,
  verification: number,
): ForecastIndicatorScore {
  const notes: string[] = [];
  const fp = policy.forecast;
  const baseline = weightedForecastValue(values, fp.weights);
  const years = effectiveYears(values.map((v) => v.value));

  let rawGrade: number | null = null;
  if (baseline !== null) {
    rawGrade = gradeForIndicator(table, d.key, baseline, sectorCoef);
    if (rawGrade === null) notes.push('لا جدول درجات لهذا المؤشر — غير محتسب');
  } else {
    notes.push('لا سنوات توقع لحساب المتوسط المرجّح');
  }

  let confidence: number | null = null;
  let adjusted: number | null = rawGrade;
  if (rawGrade !== null) {
    confidence = confidenceCoefficient(null, hasHistory, policy); // تُعاد من المنسّق بالفجوة الفعلية
    adjusted = rawGrade;
  }

  // خصم تذبذب التوقعات (اختياري من الإعدادات)
  let volDiscount = 0;
  if (fp.volApply && baseline !== null) {
    const ordered = values.filter((v) => v.value !== null).map((v) => v.value as number);
    const row = table.rows.find((r) => r.name === TABLE_ROW_BY_KEY[d.key]);
    const direction = row?.direction ?? 1;
    const cv = volatilityMetric(ordered, policy.volatility.metric);
    const vd = volatilityDiscount(cv, years, policy, direction, ordered);
    volDiscount = vd.discount;
  }

  let finalGrade: number | null = null;
  if (adjusted !== null) {
    finalGrade = Math.max(policy.volatility.minGrade, adjusted - volDiscount);
  }

  return {
    id: d.id, key: d.key, name: d.name, weight: d.weight, importance: d.importance,
    values: values.map((v) => ({ year: v.year, value: v.value })),
    baseline,
    rawGrade,
    referenceGrade,
    confidence,
    optimismGap: null, // يُملأ على مستوى المحور من المنسّق
    adjustedGrade: adjusted,
    volatilityDiscount: volDiscount,
    finalGrade,
    sectorCoef: sectorCoef !== 1 ? sectorCoef : null,
    careStatus: null,
    verification,
    scoreable: finalGrade !== null && verification > 0,
    computed: baseline !== null,
    notes,
  };
}

/**
 * درجة معدلة بمعامل الثقة على مستوى المحور (فجوة التفاؤل واحدة لكل الطلب):
 * تُعاد حساب الدرجات المعدلة هنا بعد تحديد الفجوة.
 */
export function applyConfidenceAndFinal(
  scores: ForecastIndicatorScore[],
  gap: number | null,
  hasHistory: boolean,
  policy: PolicyBundle,
): ForecastIndicatorScore[] {
  const conf = confidenceCoefficient(gap, hasHistory, policy);
  for (const s of scores) {
    s.confidence = conf;
    s.optimismGap = gap;
    if (s.rawGrade !== null) {
      const ref = s.referenceGrade;
      let adjusted: number;
      if (ref !== null && s.rawGrade > ref) {
        adjusted = ref + (s.rawGrade - ref) * conf;
      } else {
        adjusted = s.rawGrade;
      }
      s.adjustedGrade = adjusted;
      s.finalGrade = Math.max(policy.volatility.minGrade, adjusted - s.volatilityDiscount);
      s.scoreable = s.finalGrade !== null && s.verification > 0;
    }
  }
  return scores;
}
