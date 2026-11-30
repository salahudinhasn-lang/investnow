import { describe, it, expect } from 'vitest';
import { determineStage, axisWeightsForStage } from '@/lib/engine/stage';
import { baselineValue, volatilityMetric, volatilityDiscount, isImprovingPath, shortHistoryDiscount } from '@/lib/engine/volatility';
import { gradeFromCuts } from '@/lib/engine/tables';
import { confidenceCoefficient, optimismGap } from '@/lib/engine/forecast-score';
import { annualPayment, computeProforma, applyProformaMinimum } from '@/lib/engine/proforma';
import { sectorCoefficients } from '@/lib/engine/questions';
import { defaultPolicy, defaultSectorRefs } from './helpers';
import { loadAll, referenceWithVariant } from '@/lib/engine/defaults';

const policy = defaultPolicy();

// ============================================================
// النمو والمرحلة (3.1)
// ============================================================
describe('النمو وتحديد المرحلة', () => {
  const company = { name: 'س', commercialRegister: '1010000000', sector: 'عام', stageMethod: 'آلي من النمو', stageManual: null, goingConcernDoubt: 'لا', defaultProbability: null, topCustomer: null, top3Customers: null, topSupplier: null, ltmRevenue: null, ltmPrevRevenue: null };

  it('النمو التاريخي = آخر سنة (الافتراضي)', () => {
    const s = determineStage(company, [120, 150, 185], [], policy);
    expect(s.histGrowth).toBeCloseTo(185 / 150 - 1, 10);
    expect(s.histGrowth).toBeCloseTo(0.23333, 3);
  });

  it('النمو التاريخي = CAGR عند اختيار المقياس', () => {
    const p = structuredClone(policy);
    p.stage.metric = 'CAGR';
    const s = determineStage(company, [120, 150, 185], [], p);
    expect(s.histGrowth).toBeCloseTo(Math.sqrt(185 / 120) - 1, 10);
    expect(s.histGrowth).toBeCloseTo(0.24117, 3);
  });

  it('نمو التوقعات: CAGR من آخر تاريخية إلى آخر توقع', () => {
    const s = determineStage(company, [120, 150, 185], [220, 260, 300], policy);
    expect(s.forecastGrowthRaw).toBeCloseTo(Math.pow(300 / 185, 1 / 3) - 1, 10);
    expect(s.forecastGrowthRaw).toBeCloseTo(0.17494, 3);
  });

  it('سقف التفاؤل: التوقعات تُقيَّد بالتاريخي + 25%', () => {
    const s = determineStage(company, [120, 150, 185], [220 * 2.5, 260 * 2.5, 300 * 2.5], policy);
    expect(s.forecastGrowthRaw).toBeCloseTo(0.59485, 3);
    expect(s.forecastCapApplied).toBeCloseTo(0.23333 + 0.25, 3);
    expect(s.forecastGrowthApproved).toBeCloseTo(0.48333, 3);
    expect(s.weightedGrowth).toBeCloseTo(0.7 * 0.23333 + 0.3 * 0.48333, 3);
  });

  it('المرجّح 21.6% ⇒ نمو', () => {
    const s = determineStage(company, [120, 150, 185], [220, 260, 300], policy);
    expect(s.weightedGrowth).toBeCloseTo(0.21583, 3);
    expect(s.stage).toBe('نمو');
  });

  it('نمو تاريخي 2% مع توقعات قوية ⇒ ناضجة (التوقعات لا ترفع المرحلة)', () => {
    const s = determineStage(company, [100, 102], [220, 260, 300], policy);
    expect(s.histGrowth).toBeCloseTo(0.02, 6);
    // نمو التوقعات من آخر تاريخية (102): CAGR ≈ 43.3% يُقيَّد بالسقف 27%
    expect(s.forecastCapApplied).toBeCloseTo(0.27, 6);
    expect(s.forecastGrowthApproved).toBeCloseTo(0.27, 6);
    expect(s.weightedGrowth).toBeCloseTo(0.7 * 0.02 + 0.3 * 0.27, 6);
    expect(s.weightedGrowth).toBeCloseTo(0.095, 3);
    expect(s.stage).toBe('ناضجة'); // أقل من 10% رغم قوة التوقعات
  });

  it('قصر التاريخ (< 2 سنة) ⇒ ناشئة مباشرة', () => {
    const s = determineStage(company, [185], [220, 260, 300], policy);
    expect(s.shortHistoryTriggered).toBe(true);
    expect(s.stage).toBe('ناشئة');
    const p = structuredClone(policy);
    p.stage.shortHistory = false;
    const s2 = determineStage(company, [185], [220, 260, 300], p);
    expect(s2.shortHistoryTriggered).toBe(false);
  });

  it('الطريقة اليدوية تغلب الحساب', () => {
    const c = { ...company, stageMethod: 'يدوي', stageManual: 'ناشئة' as const };
    const s = determineStage(c, [120, 150, 185], [220, 260, 300], policy);
    expect(s.stage).toBe('ناشئة');
    expect(s.manualOverride).toBe(true);
  });

  it('غياب بيانات النمو: يدوية وإلا «نمو»', () => {
    const s = determineStage(company, [], [], policy);
    expect(s.stage).toBe('نمو');
    const c = { ...company, stageMethod: 'يدوي', stageManual: 'ناضجة' as const };
    const s2 = determineStage(c, [], [], policy);
    expect(s2.stage).toBe('ناضجة');
  });

  it('أوزان المحاور حسب المرحلة (3.2)', () => {
    expect(axisWeightsForStage('ناشئة', policy)).toEqual({ hist: 0.08, fut: 0.12, mgt: 0.3, perf: 0.28, cred: 0.12, leg: 0.1 });
    expect(axisWeightsForStage('نمو', policy)).toEqual({ hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.2, cred: 0.15, leg: 0.1 });
    expect(axisWeightsForStage('ناضجة', policy)).toEqual({ hist: 0.28, fut: 0.17, mgt: 0.13, perf: 0.14, cred: 0.18, leg: 0.1 });
  });

  it('الأوزان الثابتة أ/ب من الإعدادات', () => {
    const p = structuredClone(policy);
    p.stage.axesMode = 'ثابتة';
    p.stage.fixedSet = 'أ';
    expect(axisWeightsForStage('نمو', p)).toEqual({ hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.2, cred: 0.15, leg: 0.1 });
    p.stage.fixedSet = 'ب';
    expect(axisWeightsForStage('نمو', p).perf).toBeCloseTo(0.225, 6);
    expect(axisWeightsForStage('نمو', p).cred).toBeCloseTo(0.175, 6);
    expect(axisWeightsForStage('نمو', p).leg).toBeCloseTo(0.05, 6);
  });
});

// ============================================================
// التذبذب (6.1)
// ============================================================
describe('القيمة الأساس والتذبذب', () => {
  it('القيمة الأساس: أوزان 50/30/20 للأحدث أولًا (3 سنوات)', () => {
    expect(baselineValue([10, 20, 30], policy)).toBeCloseTo(0.5 * 30 + 0.3 * 20 + 0.2 * 10, 10);
  });
  it('سنتان: 60/40، وسنة واحدة: 100%', () => {
    expect(baselineValue([10, 20], policy)).toBeCloseTo(0.6 * 20 + 0.4 * 10, 10);
    expect(baselineValue([42], policy)).toBe(42);
  });

  it('مقياس التذبذب: انحراف المجتمع ÷ |المتوسط| لثلاث سنوات', () => {
    const cv = volatilityMetric([1.30, 0.9259, 0.6111], 'انحراف المجتمع');
    const mean = (1.30 + 0.9259 + 0.6111) / 3;
    const sd = Math.sqrt(((1.30 - mean) ** 2 + (0.9259 - mean) ** 2 + (0.6111 - mean) ** 2) / 3);
    expect(cv).toBeCloseTo(sd / Math.abs(mean), 6);
  });

  it('سنتان: |س2−س1| ÷ متوسط القيم المطلقة', () => {
    expect(volatilityMetric([60.8333, 62.1486], 'انحراف المجتمع')).toBeCloseTo(Math.abs(62.1486 - 60.8333) / ((60.8333 + 62.1486) / 2), 6);
  });

  it('خيارات المقياس: عيّنة ومدى نسبي وحول خط الاتجاه', () => {
    expect(volatilityMetric([1, 2, 3], 'انحراف العينة')).toBeCloseTo(1 / 2, 6);
    expect(volatilityMetric([1, 2, 3], 'المدى النسبي')).toBeCloseTo(2 / 2, 6);
    // خط اتجاه مثالي: فروض صفرية
    expect(volatilityMetric([1, 2, 3], 'حول خط الاتجاه')).toBeCloseTo(0, 6);
  });

  it('خصم التذبذب بالشرائح: <15% ⇒ 0، 15–30% ⇒ 0.5، 30–60% ⇒ 1، >60% ⇒ 2', () => {
    const dir = 1;
    // قيم متدهورة/متعرجة (لا إعفاء التحسن) لقياس الشرائح الصافية
    expect(volatilityDiscount(0.10, 3, policy, dir, [1.5, 1.2, 1.0]).discount).toBe(0);
    expect(volatilityDiscount(0.20, 3, policy, dir, [2, 1.5, 1.0]).discount).toBe(0.5);
    expect(volatilityDiscount(0.45, 3, policy, dir, [2.2, 1.4, 1.0]).discount).toBe(1);
    expect(volatilityDiscount(0.70, 3, policy, dir, [3.5, 2.2, 1.0]).discount).toBe(2);
    // المسار المتحسن بنفس التذبذب يعفى
    expect(volatilityDiscount(0.70, 3, policy, dir, [1.0, 2.2, 3.5]).discount).toBe(0);
  });

  it('حد الخصم الأقصى: 2 لثلاث سنوات، 1 لسنتين، 0 لسنة', () => {
    const dir = 1;
    expect(volatilityDiscount(0.9, 3, policy, dir, [5, 2.5, 1]).discount).toBe(2);
    expect(volatilityDiscount(0.9, 2, policy, dir, [5, 1]).discount).toBe(1);
    expect(volatilityDiscount(0.9, 1, policy, dir, [5]).discount).toBe(0);
  });

  it('إعفاء المسار المتحسن (المعتمد): الرافعة 2.30→1.56→1.09 (اتجاه ↓ تحسّن) بلا خصم', () => {
    expect(isImprovingPath([2.30, 1.56, 1.09], -1)).toBe(true);
    expect(volatilityDiscount(0.45, 3, policy, -1, [2.30, 1.56, 1.09]).discount).toBe(0);
    expect(volatilityDiscount(0.45, 3, policy, -1, [2.30, 1.56, 1.09]).exempted).toBe(true);
  });

  it('التراجع يُخصم، والمتعرّج يُخصم', () => {
    expect(volatilityDiscount(0.45, 3, policy, -1, [1.09, 1.56, 2.30]).discount).toBe(1);
    expect(volatilityDiscount(0.45, 3, policy, -1, [1.5, 1.2, 2.0]).discount).toBe(1);
    // إيقاف الإعفاء من الإعدادات يلغي الاستثناء
    const p = structuredClone(policy);
    p.volatility.improveExempt = false;
    expect(volatilityDiscount(0.45, 3, p, -1, [2.30, 1.56, 1.09]).discount).toBe(1);
  });

  it('خصم قصر التاريخ: 3+ ⇒ 0، سنتان ⇒ 1، سنة ⇒ 2', () => {
    expect(shortHistoryDiscount(3, policy)).toBe(0);
    expect(shortHistoryDiscount(2, policy)).toBe(1);
    expect(shortHistoryDiscount(1, policy)).toBe(2);
  });
});

// ============================================================
// جداول الدرجات للاتجاهين (5.2)
// ============================================================
describe('جداول الدرجات', () => {
  it('اتجاه ↑: الدرجة = 1 + عدد نقاط الفصل الأقل من القيمة', () => {
    // نمو المبيعات dir 1: cuts [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1]
    expect(gradeFromCuts(0.2333, [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1], 1)).toBe(5);
    expect(gradeFromCuts(0, [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1], 1)).toBe(1);
    expect(gradeFromCuts(0.05, [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1], 1)).toBe(2);
    expect(gradeFromCuts(1.5, [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1], 1)).toBe(9);
  });

  it('اتجاه ↓: الدرجة = 1 + عدد النقاط الأكبر/المساوية للقيمة', () => {
    // الرافعة dir -1: cuts [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25]
    expect(gradeFromCuts(1.30, [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25], -1)).toBe(6); // 4,3,2.5,2,1.5 ≥ 1.30
    expect(gradeFromCuts(0.5, [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25], -1)).toBe(8); // يتضمن المساواة
    expect(gradeFromCuts(4.0, [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25], -1)).toBe(2); // المساواة تعدّ
    expect(gradeFromCuts(5, [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25], -1)).toBe(1);
  });

  it('الدرجتان الحديتان 1 و9 عبر جدول الهوامش', () => {
    // هامش إجمالي dir 1: cuts [0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9]
    const cuts = [0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9];
    expect(gradeFromCuts(0.04, cuts, 1)).toBe(1);
    expect(gradeFromCuts(0.91, cuts, 1)).toBe(9);
  });
});

// ============================================================
// معامل الثقة والمؤشر المتوقع (6.2)
// ============================================================
describe('معامل الثقة', () => {
  it('الشرائح: ≤10% ⇒ 1؛ ≤25% ⇒ 0.85؛ ≤50% ⇒ 0.70؛ أكثر ⇒ الافتراضي', () => {
    expect(confidenceCoefficient(0.05, true, policy)).toBe(1);
    expect(confidenceCoefficient(0.10, true, policy)).toBe(1);
    expect(confidenceCoefficient(0.25, true, policy)).toBe(0.85);
    expect(confidenceCoefficient(0.50, true, policy)).toBe(0.7);
    expect(confidenceCoefficient(0.80, true, policy)).toBe(policy.forecast.confidenceDefault);
  });

  it('فجوة التفاؤل = أكبر فجوة (نمو المبيعات أو الهامش الصافي) مرصودة من صفر', () => {
    expect(optimismGap(0.15, 0.10, null, null)).toBeCloseTo(0.05, 10);
    expect(optimismGap(0.05, 0.10, 0.20, 0.12)).toBeCloseTo(0.08, 10);
    expect(optimismGap(0.05, 0.20, 0.10, 0.12)).toBe(0);
    expect(optimismGap(null, 0.10, null, null)).toBeNull();
  });

  it('بلا تاريخ: معامل 0.60 ودرجة مرجع 3 (من الإعدادات)', () => {
    expect(confidenceCoefficient(null, false, policy)).toBe(0.6);
    expect(policy.forecast.reference).toBe(3);
    expect(policy.forecast.noHistory).toBe(0.6);
  });
});

// ============================================================
// ما بعد التمويل (6.4)
// ============================================================
describe('مؤشرات الدين بعد التمويل', () => {
  const stmt = { year: 2025, label: 'G', sourceType: 'مدققة', rev: 185e6, cogs: 117e6, sga: 32e6, da: 4e6, other: 1.5e6, int: 2.8e6, tax: 3e6, cash: 22e6, sti: 0, ar: 35e6, inv: 30e6, oca: 4e6, nfa: 38e6, onca: 2e6, ap: 27e6, std: 7e6, cltd: 3e6, ocl: 8e6, ltd: 12e6, oncl: 2e6, cap: 30e6, re: 42e6, cfo: 22e6, capex: 8e6, prin: 3e6, div: 6e6, neweq: 0, newdebt: 0 } as import('@/lib/engine/types').Statement;

  it('القسط السنوي المتساوي = A×r ÷ (1−(1+r)^−n)', () => {
    expect(annualPayment(40e6, 0.08, 4)).toBeCloseTo(40e6 * 0.08 / (1 - Math.pow(1.08, -4)), 0);
    expect(annualPayment(40e6, 0.08, 4)).toBeCloseTo(12076832.18, 1);
    expect(annualPayment(12, 0, 3)).toBeCloseTo(4, 10);
  });

  it('القيم بعد التمويل على آخر سنة تاريخية', () => {
    const pf = computeProforma(stmt, 40e6, 48, 'تمويل دين', referenceWithVariant('policy_aligned').tables.hist, policy);
    expect(pf.applied).toBe(true);
    const pmt = annualPayment(40e6, 0.08, 4);
    expect(pf.values.lev).toBeCloseTo((22e6 + 40e6) / 36e6, 6);
    expect(pf.values.gear).toBeCloseTo(62e6 / 72e6, 6);
    expect(pf.values.icr).toBeCloseTo(32e6 / (2.8e6 + 40e6 * 0.08), 6);
    expect(pf.values.dscr).toBeCloseTo(36e6 / (2.8e6 + 40e6 * 0.08 + 3e6 + pmt), 6);
  });

  it('لا تطبيق على الاستثمار أو بلا مبلغ', () => {
    expect(computeProforma(stmt, 40e6, 48, 'استثمار', referenceWithVariant('policy_aligned').tables.hist, policy).applied).toBe(false);
    expect(computeProforma(stmt, null, 48, 'تمويل دين', referenceWithVariant('policy_aligned').tables.hist, policy).applied).toBe(false);
    const p = structuredClone(policy);
    p.proforma.on = false;
    expect(computeProforma(stmt, 40e6, 48, 'تمويل دين', referenceWithVariant('policy_aligned').tables.hist, p).applied).toBe(false);
  });

  it('قاعدة الأدنى: درجة المؤشر = الأدنى بين التاريخية وبعد التمويل', () => {
    const table = referenceWithVariant('policy_aligned').tables.hist;
    const pf = computeProforma(stmt, 40e6, 48, 'تمويل دين', table, policy);
    const mk = (key: string, g: number) => ({ key, rawGrade: g, finalGrade: g, proformaGrade: null, proformaApplied: false, notes: [] as string[], weight: 0.08, verification: 1 }) as unknown as import('@/lib/engine/types').HistIndicatorScore;
    const scores = [mk('LEV', 7), mk('ICR', 9), mk('DSCR', 9)];
    applyProformaMinimum(scores, pf);
    expect(scores.find((s) => s.key === 'LEV')!.finalGrade).toBeLessThan(7);
    expect(scores.find((s) => s.key === 'ICR')!.finalGrade).toBe(8); // ICR بعد التمويل 5.33 ⇒ درجة 8 أدنى من 9
    expect(scores.find((s) => s.key === 'DSCR')!.finalGrade).toBeLessThan(9);
  });
});

// ============================================================
// معامل القطاع (10)
// ============================================================
describe('المرجع القطاعي', () => {
  const refs = [
    { sector: 'عام', indicatorKey: 'GPM', sectorValue: 0.30, marketValue: 0.30 },
    { sector: 'المقاولات والإنشاءات', indicatorKey: 'AP', sectorValue: 150, marketValue: 75 },
    { sector: 'المقاولات والإنشاءات', indicatorKey: 'GPM', sectorValue: 0.15, marketValue: 0.30 },
    { sector: 'نوادر', indicatorKey: 'CFO', sectorValue: 0.9, marketValue: 0.10 },
  ];

  it('القطاع «عام» معامل محايد (لا صفوف تُطبَّق)', () => {
    const { coefficients } = sectorCoefficients('عام', refs, policy);
    expect(Object.keys(coefficients).length).toBe(0);
    const allOne = sectorCoefficients('عام', [...refs, { sector: 'عام', indicatorKey: 'GPM', sectorValue: 0.4, marketValue: 0.3 }], policy);
    expect(Object.keys(allOne.coefficients).length).toBe(0);
  });

  it('المعامل = قطاع ÷ سوق مقيّدًا بين 0.5 و2', () => {
    const { coefficients } = sectorCoefficients('المقاولات والإنشاءات', refs, policy);
    expect(coefficients['AP']).toBeCloseTo(2, 6); // 150/75 = 2
    expect(coefficients['GPM']).toBeCloseTo(0.5, 6); // 0.15/0.30 = 0.5
    const extreme = sectorCoefficients('نوادر', refs, policy);
    expect(extreme.coefficients['CFO']).toBeCloseTo(2, 6); // 9 مقيّد إلى السقف
  });

  it('تغيّر حدود أيام الدائنين للمقاولات: نقاط الفصل × المعامل تُنزل الدرجة', () => {
    // أيام الدائنين dir 1: cuts [15,30,45,60,90,120,180,240] — قيمة 76.4 ⇒ درجة 5
    const cuts = [15, 30, 45, 60, 90, 120, 180, 240];
    expect(gradeFromCuts(76.43, cuts, 1, 1)).toBe(5);
    // بمعامل المقاولات 2: النقاط تتضاعف ⇒ درجة 3 (تغيّر الحدود الفعّالة)
    expect(gradeFromCuts(76.43, cuts, 1, 2)).toBe(3);
  });
});
