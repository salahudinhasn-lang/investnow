import { HistIndicatorScore, IndicatorDef, PolicyBundle, ScoreTable, Statement } from './types';
import { baselineValue, effectiveYears, volatilityDiscount, volatilityMetric, shortHistoryDiscount } from './volatility';
import { gradeForIndicator, TABLE_ROW_BY_KEY } from './tables';
import { PerYear } from './indicators';

/**
 * درجة المؤشر التاريخي — القسم 6.1 حرفيًا:
 * قيمة أساس مرجّحة، قياس تذبذب بالمقياس المختار، خصم التذبذب مع إعفاء المسار المتحسن،
 * خصم قصر التاريخ، خصم البيانات الداخلية (غير المدققة)، حد أدنى 1.
 * حالة العناية تُستخرج لاحقًا من الدرجة الخام قبل الخصومات (لا عقوبة مزدوجة).
 * كل الحدود تُقرأ من حزمة السياسة — لا أرقام في الشيفرة.
 */
export function scoreOneHistIndicator(
  d: IndicatorDef,
  values: PerYear[],
  hist: Statement[],
  table: ScoreTable,
  policy: PolicyBundle,
  sectorCoef: number,
  verification: number,
): HistIndicatorScore {
  const notes: string[] = [];
  const vals = values.map((v) => v.value);
  const years = effectiveYears(vals);
  const baseline = baselineValue(vals as number[], policy);
  const row = table.rows.find((r) => r.name === TABLE_ROW_BY_KEY[d.key]);
  const direction = row?.direction ?? 1;

  let rawGrade: number | null = null;
  if (baseline !== null && years >= 1) {
    rawGrade = gradeForIndicator(table, d.key, baseline, sectorCoef);
    if (rawGrade === null) notes.push('لا جدول درجات لهذا المؤشر — غير محتسب');
  } else {
    notes.push('لا بيانات كافية لحساب القيمة الأساس');
  }

  const ordered = values.filter((v) => v.value !== null).map((v) => v.value as number);
  const cv = volatilityMetric(ordered, policy.volatility.metric);
  const vd = volatilityDiscount(cv, years, policy, direction, ordered);
  if (vd.exempted) notes.push('إعفاء المسار المتحسن — لا خصم تذبذب');

  const shortDisc = shortHistoryDiscount(years, policy);
  const lastStmt = hist[hist.length - 1];
  const audited = lastStmt ? lastStmt.sourceType === 'مدققة' : false;
  const internalDisc = audited ? 0 : policy.volatility.internalData;
  if (lastStmt && !audited) notes.push('آخر سنة غير مدققة — خصم البيانات الداخلية');

  let finalGrade: number | null = null;
  if (rawGrade !== null) {
    finalGrade = Math.max(
      policy.volatility.minGrade,
      rawGrade - vd.discount - shortDisc - internalDisc,
    );
  }

  return {
    id: d.id, key: d.key, name: d.name, weight: d.weight, importance: d.importance,
    values: values.map((v) => ({ year: v.year, value: v.value })),
    baseline,
    rawGrade,
    volatility: cv,
    volatilityDiscount: vd.discount,
    improvementExempt: vd.exempted,
    shortHistoryDiscount: shortDisc,
    internalDataDiscount: internalDisc,
    finalGrade,
    sectorCoef: sectorCoef !== 1 ? sectorCoef : null,
    careStatus: null, // تُملأ في طبقة البوابات من الدرجة الخام
    verification,
    scoreable: finalGrade !== null && verification > 0,
    proformaApplied: false,
    proformaGrade: null,
    computed: baseline !== null,
    notes,
  };
}

export function scoreHistIndicators(
  defs: IndicatorDef[],
  perYear: Record<string, PerYear[]>,
  hist: Statement[],
  table: ScoreTable,
  policy: PolicyBundle,
  coefficients: Record<string, number>,
  docVerification: Record<string, number>,
): HistIndicatorScore[] {
  return defs.map((d) =>
    scoreOneHistIndicator(d, perYear[d.key] ?? [], hist, table, policy, coefficients[d.key] ?? 1, docVerification[d.key] ?? 1),
  );
}
