import { describe, expect, it } from 'vitest';
import { buildChecklist, buildExtras, computeDecision, type VerificationState } from '../src/lib/valuation/verify';
import { computeFundingScore } from '../src/lib/valuation/funding-score';
import type { ValuationResult } from '../src/lib/valuation/types';

const baseAnswers: Record<string, unknown> = {
  company_name: 'شركة اختبار',
  revenue_ttm: 2_000_000,
  gross_margin: 62,
  ebitda_ttm: 150_000,
  revenue_growth_hist: 35,
  active_customers: 40,
  top3_concentration: 30,
  churn: 8,
  cash_balance: 900_000,
  tech_ownership: 'registered',
  team_cv: 'yes',
  prior_startup: 'yes',
  regulatory_licenses: ['none'],
  social_proof: 'none',
};

const result = (stake: number | null): ValuationResult => ({
  currency: 'SAR',
  asOf: new Date().toISOString(),
  companyName: 'شركة اختبار',
  country: 'SA',
  sector: 'tech',
  stage: 'seed',
  methods: [],
  weightedEv: 10_000_000,
  equityValue: 10_000_000,
  valueLow: 8_000_000,
  valueMid: 10_000_000,
  valueHigh: 12_000_000,
  investment: 2_000_000,
  preMoney: 10_000_000,
  postMoney: 12_000_000,
  investorStakePct: stake,
  sharePrice: null,
  wacc: 0.24,
  completeness: 0.9,
  rangePct: 0.2,
  drivers: [],
  notes: [],
  disclaimer: '',
});

function emptyState(): VerificationState {
  return { items: {}, extras: {} };
}

function verifyAll(answers: Record<string, unknown>, extras: string[] = []): VerificationState {
  const state = emptyState();
  for (const i of buildChecklist(answers)) {
    state.items[i.key] = { verified: true, docId: 'doc-1', docName: `${i.key}.pdf` };
  }
  for (const e of buildExtras(answers)) state.extras[e.key] = extras[0] ?? 'إجابة موثقة';
  return state;
}

describe('قائمة التحقق المستندي', () => {
  it('تطلب قوائم مالية وإثبات إيراد عند وجود إيراد', () => {
    const keys = buildChecklist(baseAnswers).map((i) => i.key);
    expect(keys).toContain('financial_statements');
    expect(keys).toContain('revenue_evidence');
    expect(keys).toContain('cap_table');
  });

  it('تطلب تراخيص فقط عند وجود نشاط منظّم', () => {
    expect(buildChecklist(baseAnswers).map((i) => i.key)).not.toContain('licenses');
    const withLicense = buildChecklist({ ...baseAnswers, regulatory_licenses: ['fintech'] }).map((i) => i.key);
    expect(withLicense).toContain('licenses');
  });
});

describe('الأسئلة الإضافية', () => {
  it('تولّد سؤالًا عند نمو يتجاوز 100%', () => {
    expect(buildExtras({ ...baseAnswers, revenue_growth_hist: 180 }).map((e) => e.key)).toContain('growth_basis');
  });

  it('تولّد سؤالًا عند تركّز عملاء مرتفع', () => {
    expect(buildExtras({ ...baseAnswers, top3_concentration: 70 }).map((e) => e.key)).toContain('concentration_plan');
  });
});

describe('قرار التمويل', () => {
  it('قبول مبدئي عندما لا مستندات', () => {
    const d = computeDecision(baseAnswers, result(0.2), emptyState());
    expect(d.ready).toBe(false);
    expect(['قبول مبدئي', 'قبول مبدئي مشروط']).toContain(d.level);
  });

  it('لا يصدر قرارًا نهائيًا قبل استكمال كل البنود المطلوبة', () => {
    const d = computeDecision(baseAnswers, result(0.2), emptyState());
    expect(d.ready).toBe(false);
    expect(d.reasons.join(' ')).toMatch(/بانتظار|مستند/);
  });

  it('يصدر قبولًا نهائيًا بعد التحقق الكامل', () => {
    const state = verifyAll(baseAnswers);
    const d = computeDecision(baseAnswers, result(0.2), state);
    expect(d.ready).toBe(true);
    expect(d.level).toBe('قبول نهائي');
  });

  it('يرفض عند وجود مستند مرفوض ولو كانت بقية البنود متحققة', () => {
    const state = verifyAll(baseAnswers);
    const first = buildChecklist(baseAnswers)[0];
    state.items[first.key] = { verified: false, rejected: true, note: 'غير مطابق' };
    const d = computeDecision(baseAnswers, result(0.2), state);
    expect(d.level).toBe('مرفوض');
    expect(d.ready).toBe(true);
  });

  it('يشترط تخفيض الجولة عند تجاوز حصة المستثمر 70%', () => {
    const state = verifyAll(baseAnswers);
    const d = computeDecision(baseAnswers, result(0.85), state);
    expect(d.level).toBe('قبول بشروط');
  });
});

describe('الدرجة التمويلية', () => {
  it('تقع بين 0 و10 وتتحسن مع التحقق', () => {
    const before = computeFundingScore(baseAnswers, result(0.2), emptyState());
    const after = computeFundingScore(baseAnswers, result(0.2), verifyAll(baseAnswers));
    expect(before.score).toBeGreaterThanOrEqual(0);
    expect(before.score).toBeLessThanOrEqual(10);
    expect(after.score).toBeGreaterThan(before.score);
  });

  it('تنخفض عند غياب الإيراد والتقييم غير المكتمل', () => {
    const weak = computeFundingScore({}, { ...result(0.55), completeness: 0.2 }, emptyState());
    expect(weak.score).toBeLessThan(5);
    expect(weak.band).toBe('ضعيف');
  });

  it('تفسّر كل مكوّن بنقاطه وحدّه الأعلى', () => {
    const s = computeFundingScore(baseAnswers, result(0.2), verifyAll(baseAnswers));
    expect(s.parts).toHaveLength(5);
    expect(s.parts.reduce((a, p) => a + p.max, 0)).toBe(10);
    for (const p of s.parts) expect(p.points).toBeLessThanOrEqual(p.max);
  });
});
