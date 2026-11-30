import { PolicyBundle, ScoreTable, Statement, HistIndicatorScore } from './types';
import { ebit, ebitda, equity, totalDebt } from './indicators';
import { gradeForIndicator } from './tables';

/**
 * مؤشرات الدين بعد التمويل (Pro forma) — القسم 6.4 حرفيًا:
 * تنطبق على «تمويل دين/مختلط» مع مبلغ ومدة.
 * القسط السنوي المتساوي = المبلغ × r ÷ (1 − (1+r)^−n) بسعر مفترض من الإعدادات.
 * بعد التمويل: الرافعة = (الدين الحالي + المبلغ) ÷ EBITDA؛ الدين/الملكية بالمثل؛
 * الفوائد = فوائد حالية + فوائد السنة الأولى؛ خدمة الدين = EBITDA ÷ (فوائد + أقساط + قسط التمويل).
 * درجة كل مؤشر دين من الأربعة = الأدنى بين الدرجة التاريخية ودرجتها بعد التمويل.
 */
export interface ProformaResult {
  applied: boolean;
  annualPayment: number | null;
  years: number | null;
  values: { lev: number | null; gear: number | null; icr: number | null; dscr: number | null };
  grades: { lev: number | null; gear: number | null; icr: number | null; dscr: number | null };
  notes: string[];
}

export function annualPayment(amount: number, rate: number, years: number): number {
  if (years <= 0) return amount;
  if (rate <= 0) return amount / years;
  return (amount * rate) / (1 - Math.pow(1 + rate, -years));
}

export function computeProforma(
  lastHist: Statement,
  amount: number | null,
  tenorMonths: number | null,
  requestType: string,
  table: ScoreTable,
  policy: PolicyBundle,
): ProformaResult {
  const notes: string[] = [];
  const pf = policy.proforma;
  const applies = pf.on && (requestType === 'تمويل دين' || requestType === 'مختلط') && !!amount && !!tenorMonths;
  if (!applies) {
    return {
      applied: false, annualPayment: null, years: null,
      values: { lev: null, gear: null, icr: null, dscr: null },
      grades: { lev: null, gear: null, icr: null, dscr: null },
      notes: [requestType === 'استثمار' ? 'طلب استثمار — لا مؤشرات بعد التمويل' : 'لا مبلغ/مدة كافيان لتطبيق ما بعد التمويل'],
    };
  }
  const A = amount as number;
  const years = (tenorMonths as number) / 12;
  const r = pf.rate;
  const pmt = annualPayment(A, r, years);
  notes.push(`القسط السنوي المتساوي = ${A.toLocaleString('ar-SA')} × ${r} ÷ (1 − (1+${r})^−${years}) = ${pmt.toFixed(2)}`);

  const debt = totalDebt(lastHist);
  const eq = equity(lastHist);
  const e = ebitda(lastHist);
  const eb = ebit(lastHist);
  const newInt = (lastHist.int ?? 0) + A * r; // فوائد السنة الأولى

  const vLev = e > 0 ? (debt + A) / e : 99;
  const vGear = eq > 0 ? (debt + A) / eq : 99;
  const vIcr = (lastHist.int ?? 0) + A * r > 0 ? eb / newInt : 99;
  const svc = newInt + (lastHist.prin ?? 0) + pmt;
  const vDscr = svc > 0 ? e / svc : 99;

  const gLev = e > 0 ? gradeForIndicator(table, 'LEV', vLev) : null;
  const gGear = eq > 0 ? gradeForIndicator(table, 'GEAR', vGear) : null;
  const gIcr = gradeForIndicator(table, 'ICR', vIcr);
  const gDscr = gradeForIndicator(table, 'DSCR', vDscr);

  return {
    applied: true, annualPayment: pmt, years,
    values: { lev: vLev, gear: vGear, icr: vIcr, dscr: vDscr },
    grades: { lev: gLev, gear: gGear, icr: gIcr, dscr: gDscr },
    notes,
  };
}

/** تطبيق قاعدة الأدنى على مؤشرات الدين الأربعة */
export function applyProformaMinimum(scores: HistIndicatorScore[], proforma: ProformaResult): void {
  if (!proforma.applied) return;
  const map: Record<string, keyof ProformaResult['grades']> = {
    LEV: 'lev', GEAR: 'gear', ICR: 'icr', DSCR: 'dscr',
  };
  for (const s of scores) {
    const k = map[s.key];
    if (!k) continue;
    const pfGrade = proforma.grades[k];
    if (pfGrade === null) continue;
    s.proformaGrade = pfGrade;
    if (s.finalGrade !== null && pfGrade < s.finalGrade) {
      s.finalGrade = pfGrade;
      s.proformaApplied = true;
      s.notes.push(`قاعدة الأدنى: الدرجة بعد التمويل ${pfGrade} أدنى من التاريخية — اعتُمدت`);
    }
  }
}
