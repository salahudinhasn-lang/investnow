import { describe, it, expect } from 'vitest';
import { runValuation, computeWacc } from '../src/lib/valuation/engine';
import { answersToInput, completeness, type QuestionBank } from '../src/lib/valuation/answers';
import bank from '../data/valuation_questions.json';
import type { ValuationInput } from '../src/lib/valuation/types';

const base: ValuationInput = {
  companyName: 'شركة اختبار',
  country: 'SA',
  sector: 'tech',
  stage: 'seed',
  revenue: 0,
  revenueGrowth: 0.1,
  grossMargin: 0.5,
  ebitda: 0,
  netIncome: -500000,
  cash: 1000000,
  debt: 0,
  forecastGrowth: 0.3,
  forecastEbitdaMargin: 0.15,
  terminalGrowth: 0.02,
  investment: 3000000,
  exitYears: 5,
  stake: 'minority',
  scores: { team_score: 4, market_score: 4, product_score: 4, competition_score: 3, marketing_score: 3, funding_need_score: 3, other_score: 3 },
  berkus: { berkus_idea: 0.8, berkus_prototype: 0.8, berkus_team: 0.8, berkus_relationships: 0.5, berkus_sales: 0.4 },
  risks: {},
};

describe('محرك التقييم — قبل الإيراد', () => {
  const r = runValuation(base, { completeness: 0.9 });

  it('يستبعد DCF وVC والمضاعفات عند غياب الإيراد', () => {
    expect(r.methods.find((m) => m.key === 'dcf')?.applied).toBe(false);
    expect(r.methods.find((m) => m.key === 'vc')?.applied).toBe(false);
    expect(r.methods.find((m) => m.key === 'multiples')?.applied).toBe(false);
  });

  it('يبقي Scorecard وBerkus وRFS ويعيد قيمة موجبة', () => {
    const applied = r.methods.filter((m) => m.applied);
    expect(applied.map((m) => m.key).sort()).toEqual(['berkus', 'rfs', 'scorecard']);
    expect(r.valueMid).toBeGreaterThan(0);
  });

  it('مجموع الأوزان = 1 على الأساليب المطبقة فقط', () => {
    const sum = r.methods.reduce((a, m) => a + m.weight, 0);
    expect(sum).toBeCloseTo(1, 6);
  });

  it('النطاق يحيط القيمة المتوسطة', () => {
    expect(r.valueLow).toBeLessThan(r.valueMid);
    expect(r.valueHigh).toBeGreaterThan(r.valueMid);
  });
});

describe('محرك التقييم — بعد الإيراد', () => {
  const withRevenue: ValuationInput = { ...base, stage: 'growth', revenue: 12_000_000, ebitda: 2_400_000, forecastEbitdaMargin: 0.2 };
  const r = runValuation(withRevenue, { completeness: 1 });

  it('يشغّل أساليب الإيراد الخمسة في مرحلة النمو (Berkus مستبعدة بحكم المرحلة)', () => {
    const applied = r.methods.filter((m) => m.applied).map((m) => m.key).sort();
    expect(applied).toEqual(['dcf', 'multiples', 'rfs', 'scorecard', 'vc']);
  });

  it('القيمة المرجحة بين أدنى وأعلى قيمة أسلوب مطبّق', () => {
    const vals = r.methods.filter((m) => m.applied && m.value !== null).map((m) => m.value as number);
    expect(r.weightedEv).toBeGreaterThanOrEqual(Math.min(...vals) - 1);
    expect(r.weightedEv).toBeLessThanOrEqual(Math.max(...vals) + 1);
  });

  it('نمو أعلى ⇒ DCF أعلى', () => {
    const low = runValuation({ ...withRevenue, forecastGrowth: 0.05 }, { completeness: 1 });
    const high = runValuation({ ...withRevenue, forecastGrowth: 0.4 }, { completeness: 1 });
    const dcf = (x: typeof low) => x.methods.find((m) => m.key === 'dcf')?.value ?? 0;
    expect(dcf(high)).toBeGreaterThan(dcf(low));
  });

  it('EBITDA موجب ⇒ المضاعفات تستخدم EV/EBITDA', () => {
    const m = r.methods.find((x) => x.key === 'multiples');
    expect(m?.notes.join(' ')).toContain('EV/EBITDA');
  });
});

describe('الخصومات والنطاق', () => {
  it('حصة الأقلية أقل من المسيطرة بعد الخصومات', () => {
    const minority = runValuation({ ...base, revenue: 8_000_000, ebitda: 1_500_000, stake: 'minority' });
    const control = runValuation({ ...base, revenue: 8_000_000, ebitda: 1_500_000, stake: 'control' });
    expect(minority.equityValue).toBeLessThan(control.equityValue);
  });

  it('نسبة إكمال أقل ⇒ نطاق أوسع', () => {
    const full = runValuation(base, { completeness: 1 });
    const partial = runValuation(base, { completeness: 0.2 });
    expect(partial.rangePct).toBeGreaterThan(full.rangePct);
  });

  it('WACC بين الحد الأدنى والأعلى', () => {
    const w = computeWacc({ ...base, revenue: 5_000_000 });
    expect(w).toBeGreaterThan(0.09);
    expect(w).toBeLessThan(0.46);
  });

  it('الحساب حتمي لنفس المدخلات', () => {
    const a = runValuation(base);
    const b = runValuation(base);
    expect(a.valueMid).toBe(b.valueMid);
  });
});

describe('ربط الأجوبة بالمحرك', () => {
  const b = bank as unknown as QuestionBank;
  const answers: Record<string, unknown> = {
    company_name: 'شركة النمو',
    country: 'sa',
    sector: 'software',
    stage: 'series_a',
    revenue_ttm: 9_000_000,
    ebitda_ttm: 1_200_000,
    cash_balance: 500_000,
    total_debt: 1_000_000,
    raise_amount: 5_000_000,
    stake: 'minority',
    sector_experience_years: 12,
    founders_count: 3,
    product_readiness: 'production',
    active_customers: 40,
    customer_growth: 8,
  };

  it('يحوّل الدولة والمرحلة والقطاع إلى رموز المحرك', () => {
    const input = answersToInput(answers, b);
    expect(input.country).toBe('SA');
    expect(input.stage).toBe('early');
    expect(input.sector).toBe('tech');
  });

  it('يشتق درجات الفريق والمنتج من الأجوبة الموضوعية', () => {
    const input = answersToInput(answers, b);
    expect(input.scores.team_score).toBeGreaterThan(3);
    expect(input.scores.product_score).toBeGreaterThan(3);
    expect(input.berkus.berkus_team).toBeGreaterThan(0.6);
  });

  it('يحسب نسبة إكمال واقعية', () => {
    const pct = completeness(answers, b);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(0.3);
  });

  it('ينتج تقييمًا صالحًا من الأجوبة', () => {
    const input = answersToInput(answers, b);
    const r = runValuation(input, { completeness: completeness(answers, b) });
    expect(r.valueMid).toBeGreaterThan(0);
    expect(r.postMoney).toBeGreaterThan(r.preMoney);
    expect(r.investorStakePct).toBeGreaterThan(0);
  });
});

describe('الأسئلة المالية والإدارية تغيّر النتيجة', () => {
  const b = bank as unknown as QuestionBank;
  const baseAnswers: Record<string, unknown> = {
    company_name: 'شركة اختبار',
    country: 'sa',
    sector: 'software',
    stage: 'seed',
    revenue_ttm: 2_000_000,
    ebitda_ttm: -600_000,
    cash_balance: 1_000_000,
    total_debt: 0,
    raise_amount: 4_000_000,
    revenue_cagr_5y: 50,
    ebitda_margin_expected: 18,
    terminal_growth: 2,
    exit_horizon_years: 5,
    shares_outstanding: 1_000_000,
    stake: 'minority',
  };
  const dcfValue = (a: Record<string, unknown>) => {
    const r = runValuation(answersToInput(a, b), { completeness: 0.8 });
    return r.methods.find((m) => m.key === 'dcf')?.value ?? 0;
  };
  const vcValue = (a: Record<string, unknown>) => {
    const r = runValuation(answersToInput(a, b), { completeness: 0.8 });
    return r.methods.find((m) => m.key === 'vc')?.value ?? 0;
  };

  it('الزكاة 2.5% ترفع DCF مقابل ضريبة 20%', () => {
    expect(dcfValue({ ...baseAnswers, tax_regime: 'zakat' })).toBeGreaterThan(dcfValue({ ...baseAnswers, tax_regime: 'income_tax_20' }));
  });

  it('CAPEX الفعلي يخفض DCF عند ارتفاعه', () => {
    const lowCapex = dcfValue({ ...baseAnswers, capex_ttm: 40_000 });
    const highCapex = dcfValue({ ...baseAnswers, capex_ttm: 400_000 });
    expect(highCapex).toBeLessThan(lowCapex);
  });

  it('جودة الإيراد: إيراد متكرر عالٍ يرفع VC مقابل إيراد معاملاتي', () => {
    const recurring = vcValue({ ...baseAnswers, revenue_model: 'subscription', recurring_revenue_share: 90, churn: 2, contract_length_months: 12 });
    const transactional = vcValue({ ...baseAnswers, revenue_model: 'services', recurring_revenue_share: 5, churn: 20 });
    expect(recurring).toBeGreaterThan(transactional);
  });

  it('خيارات الموظفين ESOP تخفض سعر السهم عبر الأسهم المخففة', () => {
    const noEsop = answersToInput({ ...baseAnswers, esop: 0 }, b);
    const withEsop = answersToInput({ ...baseAnswers, esop: 10 }, b);
    const price = (i: typeof noEsop) => runValuation(i, { completeness: 0.8 }).sharePrice ?? 0;
    expect(withEsop.sharesOutstanding).toBeGreaterThan(noEsop.sharesOutstanding ?? 0);
    expect(price(withEsop)).toBeLessThan(price(noEsop));
  });

  it('التقييم السابق يُقارن في ملاحظات النتيجة', () => {
    const r = runValuation(answersToInput({ ...baseAnswers, pre_money_valuation: 9_000_000 }, b), { completeness: 0.8 });
    expect(r.notes.join(' ')).toContain('التقييم السابق قبل الجولة');
  });

  it('كل عوامل المخاطر الثلاثة المستخدمة سابقًا (تنفيذ/تركّز/عملة) تغيّر مجموع RFS', () => {
    const neutral = runValuation(answersToInput(baseAnswers, b), { completeness: 0.8 });
    const risky = runValuation(
      answersToInput({ ...baseAnswers, execution_risk: 5, concentration_risk: 5, currency_risk: 5 }, b),
      { completeness: 0.8 },
    );
    const rfs = (x: typeof neutral) => x.methods.find((m) => m.key === 'rfs')?.value ?? 0;
    expect(rfs(risky)).toBeLessThan(rfs(neutral));
  });
});
