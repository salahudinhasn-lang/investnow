import type { ValuationResult } from './types';
import { buildChecklist, buildExtras, type VerificationState } from './verify';

export interface ScorePart {
  key: string;
  label: string;
  labelEn: string;
  points: number;
  max: number;
  note: string;
  noteEn: string;
}

export interface FundingScore {
  score: number; // 0..10
  band: string;
  bandEn: string;
  parts: ScorePart[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * درجة تمويلية 0–10 مركّبة من خمسة مكوّنات قابلة للتفسير.
 * الوزن الكلي 10 نقاط. لا تُستخدم البيانات غير المُتحقق منها إلا بخفض الدرجة،
 * ولا ترفع الدرجة إلا بعد التحقق المستندي — أي أن الدرجة تتحرك مع جودة الملف لا مع حجم الوعود.
 */
export function computeFundingScore(
  answers: Record<string, unknown>,
  result: ValuationResult,
  state: VerificationState,
): FundingScore {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
  const items = buildChecklist(answers);
  const extras = buildExtras(answers);
  const verifiedRequired = items.filter((i) => i.required && state.items[i.key]?.verified).length;
  const required = Math.max(1, items.filter((i) => i.required).length);
  const extrasAnswered = extras.filter((e) => (state.extras?.[e.key] ?? '').trim()).length;

  const completeness = clamp(result.completeness ?? 0, 0, 1);
  const coverage = clamp(verifiedRequired / required, 0, 1);
  const stake = result.investorStakePct ?? 0;
  const stakeFit = stake <= 0 ? 0 : stake < 0.1 ? 0.4 : stake <= 0.35 ? 1 : stake <= 0.5 ? 0.6 : 0.2;
  const revenue = num(answers.revenue_ttm);
  const gross = num(answers.gross_margin);
  const ebitdaMargin = revenue > 0 ? num(answers.ebitda_ttm) / revenue : 0;
  const health = (revenue > 0 ? 0.5 : 0) + (gross >= 50 ? 0.5 : gross >= 25 ? 0.25 : 0) + (ebitdaMargin >= 0 ? 0.5 : 0) + (num(answers.revenue_growth_hist) >= 15 ? 0.5 : num(answers.revenue_growth_hist) > 0 ? 0.25 : 0);
  const consistency = extras.length === 0 ? 1 : clamp(extrasAnswered / extras.length, 0, 1);

  const parts: ScorePart[] = [
    {
      key: 'completeness', label: 'اكتمال البيانات', labelEn: 'Data completeness', max: 3,
      points: round1(3 * completeness),
      note: `${Math.round(completeness * 100)}% من بنك الأسئلة مُجاب`,
      noteEn: `${Math.round(completeness * 100)}% of the question bank answered`,
    },
    {
      key: 'verification', label: 'التحقق المستندي', labelEn: 'Document verification', max: 2,
      points: round1(2 * coverage),
      note: `${verifiedRequired} من ${required} بندًا إلزاميًا مُتحقق`,
      noteEn: `${verifiedRequired} of ${required} required items verified`,
    },
    {
      key: 'stake', label: 'منطقية حجم الجولة', labelEn: 'Round sizing', max: 2,
      points: round1(2 * stakeFit),
      note: stake > 0 ? `حصة المستثمر ${(stake * 100).toFixed(1)}% — النطاق الصحي 10–35%` : 'لم يُحدد مبلغ الجولة',
      noteEn: stake > 0 ? `Investor stake ${(stake * 100).toFixed(1)}% — healthy band is 10–35%` : 'Round size not provided',
    },
    {
      key: 'health', label: 'الصحة المالية', labelEn: 'Financial health', max: 2,
      points: round1(2 * clamp(health / 2, 0, 1)),
      note: `إيراد ${revenue > 0 ? 'موجب' : 'غير مُدخل'} · هامش إجمالي ${gross.toFixed(0)}% · هامش EBITDA ${(ebitdaMargin * 100).toFixed(0)}% · نمو ${num(answers.revenue_growth_hist).toFixed(0)}%`,
      noteEn: `Revenue ${revenue > 0 ? 'positive' : 'missing'} · gross ${gross.toFixed(0)}% · EBITDA ${(ebitdaMargin * 100).toFixed(0)}% · growth ${num(answers.revenue_growth_hist).toFixed(0)}%`,
    },
    {
      key: 'consistency', label: 'اتساق المعلومات', labelEn: 'Information consistency', max: 1,
      points: round1(1 * consistency),
      note: extras.length === 0 ? 'لا تناقضات تحتاج تفسيرًا' : `${extrasAnswered} من ${extras.length} سؤالًا إضافيًا مُجاب`,
      noteEn: extras.length === 0 ? 'No inconsistencies flagged' : `${extrasAnswered} of ${extras.length} follow-ups answered`,
    },
  ];

  const score = round1(parts.reduce((a, p) => a + p.points, 0));
  const band = score >= 8 ? 'قوي' : score >= 6.5 ? 'جاهز' : score >= 5 ? 'مشروط' : 'ضعيف';
  const bandEn = score >= 8 ? 'Strong' : score >= 6.5 ? 'Ready' : score >= 5 ? 'Conditional' : 'Weak';
  return { score, band, bandEn, parts };
}
