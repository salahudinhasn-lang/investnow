import type { Stage, ValuationInput } from './types';
import {
  STAGE_MAP, SECTOR_MAP, COUNTRY_CODE,
  teamScore, marketScore, productScore, competitionScore, marketingScore, fundingNeedScore,
  berkusFactors, riskFactors,
  taxRateFor, revenueQuality, capexRatio, nwcRatio, companyAge,
} from './derive';

export interface QuestionOption {
  value: string;
  label: string;
}

export interface Question {
  id: string;
  label: string;
  type: 'text' | 'number' | 'percent' | 'currency' | 'select' | 'boolean' | 'scale' | 'multiselect';
  required?: boolean;
  help?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  default?: string | number | boolean;
  options?: QuestionOption[];
  mapsTo?: string[];
  /** الحقل القانوني الذي يغذي المحرك (إن كان السؤال مدخلًا مباشرًا) */
  field?: string;
}

export interface Section {
  id: string;
  title: string;
  description?: string;
  questions: Question[];
}

export interface QuestionBank {
  version: number;
  asOf: string;
  sections: Section[];
}

/** ربط معرّفات الأسئلة بحقول المحرك المباشرة */
export const FIELD_MAP: Record<string, string> = {
  company_name: 'companyName',
  country: 'country',
  sector: 'sector',
  stage: 'stage',
  revenue_ttm: 'revenue',
  revenue_growth_hist: 'revenueGrowth',
  gross_margin: 'grossMargin',
  ebitda_ttm: 'ebitda',
  net_profit_ttm: 'netIncome',
  cash_balance: 'cash',
  total_debt: 'debt',
  revenue_cagr_5y: 'forecastGrowth',
  ebitda_margin_expected: 'forecastEbitdaMargin',
  terminal_growth: 'terminalGrowth',
  raise_amount: 'investment',
  exit_horizon_years: 'exitYears',
  exit_multiple: 'exitMultiple',
  shares_outstanding: 'sharesOutstanding',
  stake: 'stake',
};

const STAGES: Stage[] = ['idea', 'seed', 'early', 'growth', 'mature'];

function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/[,\s]/g, ''));
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/** نسبة مئوية مكتوبة 25 تعني 0.25 */
function toRatio(v: unknown, fallback = 0): number {
  const n = toNumber(v, NaN);
  if (!Number.isFinite(n)) return fallback;
  return Math.abs(n) > 1 ? n / 100 : n;
}

/**
 * تحويل الأجوبة (مفتاحها معرّف السؤال) إلى مدخلات المحرك:
 * - حقول مباشرة عبر FIELD_MAP (مالية، تمويل، هوية)
 * - درجات وعوامل مشتقة موضوعيًا عبر derive.ts
 */
export function answersToInput(
  answers: Record<string, unknown>,
  _bank: QuestionBank,
  meta?: Partial<ValuationInput>
): ValuationInput {
  const a = answers ?? {};
  const direct: Record<string, unknown> = {};
  for (const [id, key] of Object.entries(FIELD_MAP)) {
    if (a[id] !== undefined && a[id] !== '') direct[key] = a[id];
  }

  const country = COUNTRY_CODE[String(direct.country ?? meta?.country ?? 'sa').toLowerCase()] ?? 'SA';
  const stageRaw = String(direct.stage ?? meta?.stage ?? 'seed').toLowerCase();
  const stage = (STAGES.includes(STAGE_MAP[stageRaw] as Stage) ? STAGE_MAP[stageRaw] : 'seed') as Stage;
  const sector = SECTOR_MAP[String(direct.sector ?? meta?.sector ?? 'software').toLowerCase()] ?? 'services';

  const pick = (k: string, fb: number) => (direct[k] !== undefined ? toNumber(direct[k], fb) : fb);
  const ratio = (k: string, fb: number) => (direct[k] !== undefined ? toRatio(direct[k], fb) : fb);

  const scores = {
    team_score: teamScore(a),
    market_score: marketScore(a),
    product_score: productScore(a),
    competition_score: competitionScore(a),
    marketing_score: marketingScore(a),
    funding_need_score: fundingNeedScore(a),
    other_score: 3,
  };

  const revenue = pick('revenue', 0);
  const taxRate = taxRateFor(a, -1);
  const esop = toRatio(a.esop, 0);
  const sharesRaw = direct.sharesOutstanding !== undefined ? pick('sharesOutstanding', 0) : 0;
  // الأسهم بعد خيارات الموظفين (أساس مخفف) لسعر السهم العادل
  const sharesDiluted = sharesRaw > 0 ? sharesRaw * (1 + esop) : 0;

  return {
    companyName: String(direct.companyName ?? meta?.companyName ?? 'شركة بدون اسم'),
    country,
    sector,
    stage,
    revenue,
    revenueGrowth: ratio('revenueGrowth', 0.15),
    grossMargin: ratio('grossMargin', 0.4),
    ebitda: pick('ebitda', 0),
    netIncome: pick('netIncome', 0),
    cash: pick('cash', 0),
    debt: pick('debt', 0),
    forecastGrowth: ratio('forecastGrowth', 0.2),
    forecastEbitdaMargin: ratio('forecastEbitdaMargin', 0.12),
    terminalGrowth: ratio('terminalGrowth', 0.02),
    investment: pick('investment', 0),
    exitYears: pick('exitYears', 5),
    exitMultiple: direct.exitMultiple !== undefined ? pick('exitMultiple', 0) : undefined,
    sharesOutstanding: sharesDiluted > 0 ? sharesDiluted : undefined,
    stake: String(direct.stake ?? 'minority') === 'control' ? 'control' : 'minority',
    taxRate: taxRate >= 0 ? taxRate : undefined,
    revenueQuality: revenueQuality(a),
    capexPct: capexRatio(a, revenue),
    nwcPct: nwcRatio(a, revenue),
    expectedPreMoney: toNumber(a.pre_money_valuation, 0) > 0 ? toNumber(a.pre_money_valuation, 0) : undefined,
    companyAge: companyAge(a),
    scores,
    berkus: berkusFactors(a),
    risks: riskFactors(a, stage),
    raw: a,
  };
}

/** عدد الأسئلة الكلي */
export function countQuestions(bank: QuestionBank): number {
  return bank.sections.reduce((acc, s) => acc + s.questions.length, 0);
}

/** نسبة الأسئلة الإلزامية المُجابة (الأسئلة الاختيارية لا تخفض النسبة) */
export function completeness(answers: Record<string, unknown>, bank: QuestionBank): number {
  const required = bank.sections.flatMap((s) => s.questions).filter((q) => q.required !== false);
  if (!required.length) return 0;
  let answered = 0;
  for (const q of required) {
    const v = answers[q.id];
    if (v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && v.length === 0)) answered++;
  }
  return Math.min(1, answered / required.length);
}
