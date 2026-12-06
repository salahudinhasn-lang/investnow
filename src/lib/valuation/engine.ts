import policyJson from '../../../data/valuation_policy.json';
import marketJson from '../../../data/valuation_market.json';
import type { MarketData, MethodResult, Stage, ValuationInput, ValuationResult } from './types';

const P = policyJson as any;
const M = marketJson as unknown as MarketData;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const safe = (v: number | undefined | null, fallback = 0) => (Number.isFinite(v as number) ? (v as number) : fallback);

/** فئة الحجم بحسب الإيراد السنوي (ر.س) */
function sizeBucket(revenue: number): keyof MarketData['sizePremium'] {
  if (revenue < 3_000_000) return 'micro';
  if (revenue < 20_000_000) return 'small';
  if (revenue < 100_000_000) return 'mid';
  return 'large';
}

/** WACC = rf + β×ERP + CRP + علاوة المرحلة + علاوة الحجم */
export function computeWacc(input: ValuationInput): number {
  const c = M.countries[input.country] ?? M.countries.SA;
  const s = M.sectors[input.sector] ?? M.sectors.tech;
  const beta = safe(s?.beta, 1);
  const erp = safe(c?.equityRiskPremium, 0.055);
  const crp = safe(c?.countryRiskPremium, 0.008);
  const rf = safe(c?.riskFreeRate, 0.045);
  const stage = safe(P.dcf?.stagePremia?.[input.stage], safe(M.stagePremia?.[input.stage], 0.2));
  const size = safe(M.sizePremium?.[sizeBucket(input.revenue)], 0.035);
  const raw = rf + beta * (erp + crp) + stage + size;
  return clamp(raw, P.dcf.minWacc, P.dcf.maxWacc);
}

/** بطاقة الأداء: قيمة أساس حسب المرحلة معدَّلة بعوامل 1–5 */
function scorecard(input: ValuationInput): MethodResult {
  const base = safe(P.scorecard.baseByStage[input.stage], 6_000_000);
  const neutral = P.scoreScale.neutral;
  let adj = 0;
  const parts: string[] = [];
  for (const f of P.scorecard.factors) {
    const raw = safe(input.scores?.[f.source], neutral);
    const norm = (clamp(raw, 1, 5) - neutral) / 2; // −1..+1
    adj += f.weight * norm;
    if (norm !== 0) parts.push(`${f.key}:${norm > 0 ? '+' : ''}${(norm * 100).toFixed(0)}%`);
  }
  const value = base * clamp(1 + adj * 0.5, 0.4, 2.0);
  return {
    key: 'scorecard',
    label: P.methodLabels.scorecard,
    value,
    weight: 0,
    applied: true,
    notes: [`قيمة أساس ${Math.round(base).toLocaleString('ar-SA')} ر.س`, parts.length ? `تعديلات: ${parts.join('، ')}` : 'عوامل محايدة (3/5)'],
  };
}

/** Berkus: خمسة عوامل × سقف إجمالي حسب الدولة */
function berkus(input: ValuationInput): MethodResult {
  const total = safe(P.berkus.totalByCountry[input.country], 8_000_000);
  const factors = P.berkus.factors as { key: string; label: string; source: string }[];
  let sum = 0;
  const parts: string[] = [];
  for (const f of factors) {
    const v = clamp(safe(input.berkus?.[f.source], 0), 0, 1);
    sum += v;
    parts.push(`${f.label}: ${(v * 100).toFixed(0)}%`);
  }
  const value = (total * sum) / factors.length;
  return { key: 'berkus', label: P.methodLabels.berkus, value, weight: 0, applied: true, notes: parts };
}

/** مجموع عوامل المخاطر: 12 عاملًا بين −2 و+2 */
function rfs(input: ValuationInput): MethodResult {
  const base = safe(P.rfs.baseByStage[input.stage], 6_000_000);
  const keys = P.rfs.factors as string[];
  let sum = 0;
  let answered = 0;
  for (const k of keys) {
    const v = input.risks?.[k];
    if (v === undefined || v === null) continue;
    sum += clamp(safe(v, 0), -2, 2);
    answered++;
  }
  const step = P.rfs.stepPct;
  const value = Math.max(0, base * (1 + sum * step));
  return {
    key: 'rfs',
    label: P.methodLabels.rfs,
    value,
    weight: 0,
    applied: true,
    notes: [`مجموع المخاطر ${sum >= 0 ? '+' : ''}${sum} من ${keys.length} عاملًا (أُجيب ${answered})`, answered < keys.length ? 'العوامل غير المجابة عُوملت كمحايدة (0)' : 'كل العوامل مجابة'],
  };
}

/** طريقة رأس المال الجريء: قيمة الخروج مخصومة بمعدل العائد المستهدف */
function vcMethod(input: ValuationInput): MethodResult {
  const years = clamp(safe(input.exitYears, P.vc.defaultExitYears), P.vc.minExitYears, P.vc.maxExitYears);
  const irr = safe(P.vc.targetIrrByStage[input.stage], 0.4);
  const revenueMultiple = safe(M.sectors[input.sector]?.evRevenue?.mid, 2) * clamp(safe(input.revenueQuality, 1), 0.6, 1.3);
  const ebitdaMultiple = safe(input.exitMultiple ?? M.exitMultiples?.[input.sector], P.defaults.exitMultiple);
  const growth = safe(input.forecastGrowth, P.defaults.forecastGrowth);
  const exitMargin = clamp(safe(input.forecastEbitdaMargin, P.defaults.forecastEbitdaMargin), 0, 0.6);
  const notes: string[] = [];

  const exitRevenue = input.revenue * Math.pow(1 + growth, years);
  let exitValue: number;
  if (input.ebitda > 0) {
    const exitEbitda = input.ebitda * Math.pow(1 + growth, years);
    exitValue = Math.max(exitEbitda * ebitdaMultiple, exitRevenue * revenueMultiple);
    notes.push(`قيمة الخروج = إيراد السنة ${years} × مضاعف ${revenueMultiple.toFixed(1)} أو EBITDA × ${ebitdaMultiple.toFixed(1)} (الأعلى)`);
  } else {
    // شركة خاسرة تشغيليًا: الإيراد هو الأساس، ويُقارن بمضاعف EBITDA على الهامش المستهدف
    const byRevenue = exitRevenue * revenueMultiple;
    const byEbitda = exitRevenue * exitMargin * ebitdaMultiple;
    exitValue = Math.max(byRevenue, byEbitda);
    notes.push(
      `قيمة الخروج = إيراد السنة ${years} (${Math.round(exitRevenue).toLocaleString('ar-SA')} ر.س) × مضاعف إيراد ${revenueMultiple.toFixed(1)}`,
      `مقارنة بمضاعف EBITDA على هامش مستهدف ${(exitMargin * 100).toFixed(0)}%: ${Math.round(byEbitda).toLocaleString('ar-SA')} ر.س — اعتمدنا الأعلى`,
    );
  }
  const postMoney = exitValue / Math.pow(1 + irr, years);
  const investment = safe(input.investment, 0);
  const preMoney = Math.max(0, postMoney - investment);
  notes.push(
    `خصم ${(irr * 100).toFixed(0)}% سنويًا لمدة ${years} سنة`,
    `قيمة ما بعد الاستثمار ${Math.round(postMoney).toLocaleString('ar-SA')} ر.س`,
  );
  if (postMoney > 0 && investment > 0) {
    notes.push(`حصة المستثمر عند هذا السعر ${((investment / postMoney) * 100).toFixed(0)}% مقابل ${Math.round(investment).toLocaleString('ar-SA')} ر.س`);
  }
  if (preMoney <= 0) {
    return {
      key: 'vc', label: P.methodLabels.vc, value: null, weight: 0, applied: false,
      notes: ['قيمة الخروج المتوقعة لا تغطي مبلغ الاستثمار بمعدل العائد المستهدف', ...notes],
    };
  }
  return { key: 'vc', label: P.methodLabels.vc, value: preMoney, weight: 0, applied: true, notes };
}

/** DCF: توقعات 5 سنوات + قيمة نهائية */
function dcf(input: ValuationInput): MethodResult {
  const wacc = computeWacc(input);
  const years = P.dcf.projectionYears as number;
  const g = clamp(safe(input.terminalGrowth, P.dcf.defaultTerminalGrowth), 0, Math.min(P.dcf.terminalGrowthCap, wacc - 0.02));
  const tax = safe(input.taxRate, safe(M.countries[input.country]?.corporateTax, P.dcf.taxRateDefault));
  const baseGrowth = safe(input.forecastGrowth, P.defaults.forecastGrowth);
  const decay = safe(P.dcf.growthDecay, 0.75);
  const currentMarginRaw = input.revenue > 0 ? clamp(input.ebitda / input.revenue, -0.5, 0.6) : 0;
  const currentMargin = P.dcf.floorNegativeMargin && currentMarginRaw < 0 ? 0 : currentMarginRaw;
  const targetMargin = clamp(safe(input.forecastEbitdaMargin, P.defaults.forecastEbitdaMargin), -0.5, 0.6);
  const rampYears = clamp(safe(P.dcf.marginRampYears, years), 1, years);
  const capexPct = safe(input.capexPct, safe(P.dcf.capexPctRevenue, 0.04));
  const nwcPct = safe(input.nwcPct, safe(P.dcf.nwcPctRevenue, 0.1));

  let revenue = input.revenue;
  let prevRevenue = input.revenue;
  let pv = 0;
  const flows: number[] = [];
  for (let t = 1; t <= years; t++) {
    const growth = baseGrowth * Math.pow(decay, t - 1);
    prevRevenue = revenue;
    revenue = revenue * (1 + growth);
    const margin = currentMargin + (targetMargin - currentMargin) * Math.min(1, t / rampYears);
    const ebitdaT = revenue * margin;
    const capex = revenue * capexPct;
    const dnwc = (revenue - prevRevenue) * nwcPct;
    const fcf = ebitdaT * (1 - tax) - capex - dnwc;
    flows.push(fcf);
    pv += fcf / Math.pow(1 + wacc, t);
  }
  const lastFcf = flows[flows.length - 1] ?? 0;
  const gordon = (lastFcf * (1 + g)) / Math.max(0.02, wacc - g);
  // قيمة نهائية بمضاعف خروج: أدق لشركة نمو لا يزال هامشها في طور النضج
  const exitWeights = safe(P.dcf.exitMultipleWeight, 0.5);
  const lastRevenue = revenue;
  const lastEbitda = lastRevenue * targetMargin;
  const exitMultiple = safe(M.exitMultiples?.[input.sector], P.defaults.exitMultiple);
  const exitBased = lastEbitda > 0 ? lastEbitda * exitMultiple : lastRevenue * safe(M.sectors[input.sector]?.evRevenue?.mid, 2);
  const terminal = clamp(exitWeights, 0, 1) > 0 ? gordon * (1 - clamp(exitWeights, 0, 1)) + exitBased * clamp(exitWeights, 0, 1) : gordon;
  const ev = pv + terminal / Math.pow(1 + wacc, years);

  return {
    key: 'dcf',
    label: P.methodLabels.dcf,
    value: Math.max(0, ev),
    weight: 0,
    applied: true,
    notes: [
      `WACC ${(wacc * 100).toFixed(1)}% (خالي المخاطر + بيتا + علاوة دولة + مخاطر مرحلة/حجم)`,
      `نمو التوقعات ${(baseGrowth * 100).toFixed(1)}% متلاشيًا إلى ${(g * 100).toFixed(1)}%`,
      `هامش EBITDA من ${(currentMargin * 100).toFixed(1)}% إلى ${(targetMargin * 100).toFixed(1)}%`,
      `ضريبة/زكاة ${(tax * 100).toFixed(1)}% · capex ${(capexPct * 100).toFixed(1)}% من الإيراد · رأس مال عامل ${(nwcPct * 100).toFixed(0)}%`,
      ...(currentMarginRaw < 0 ? ['الهامش الحالي سالب: افتُرض الوصول إلى التعادل التشغيلي في سنة الأساس'] : []),
      `القيمة النهائية تمثل ${ev > 0 ? ((terminal / Math.pow(1 + wacc, years) / ev) * 100).toFixed(0) : 0}% من القيمة`,
      `القيمة النهائية = ${((1 - clamp(exitWeights, 0, 1)) * 100).toFixed(0)}% نمو دائم + ${(clamp(exitWeights, 0, 1) * 100).toFixed(0)}% مضاعف خروج ${exitMultiple.toFixed(1)}× على EBITDA`,
    ],
  };
}

/** المضاعفات: EV/EBITDA وEV/Revenue بحسب توفر البيانات */
function multiples(input: ValuationInput): MethodResult {
  const s = M.sectors[input.sector] ?? M.sectors.tech;
  const notes: string[] = [];
  let value = 0;
  let weightSum = 0;
  const minRev = P.multiples.minRevenueForMultiples;

  if (input.ebitda > 0) {
    const m = safe(s?.evEbitda?.mid, 10);
    value += input.ebitda * m * P.multiples.ebitdaWeightWhenPositive;
    weightSum += P.multiples.ebitdaWeightWhenPositive;
    notes.push(`EV/EBITDA ${m.toFixed(1)}× على EBITDA ${Math.round(input.ebitda).toLocaleString('ar-SA')} ر.س`);
  }
  if (input.revenue >= minRev) {
    const m = safe(s?.evRevenue?.mid, 2) * safe(s?.revenueGrowthAdj, 1) * clamp(safe(input.revenueQuality, 1), 0.6, 1.3);
    value += input.revenue * m * P.multiples.revenueWeightWhenPositive;
    weightSum += P.multiples.revenueWeightWhenPositive;
    notes.push(`EV/Revenue ${m.toFixed(1)}× على إيراد ${Math.round(input.revenue).toLocaleString('ar-SA')} ر.س (معامل القطاع ${safe(s?.revenueGrowthAdj, 1).toFixed(2)}، جودة الإيراد ${safe(input.revenueQuality, 1).toFixed(2)})`);
  }
  if (!weightSum) {
    return { key: 'multiples', label: P.methodLabels.multiples, value: null, weight: 0, applied: false, notes: ['لا إيراد كافٍ ولا EBITDA موجب لتطبيق المضاعفات'] };
  }
  return { key: 'multiples', label: P.methodLabels.multiples, value: value / weightSum, weight: 0, applied: true, notes };
}

/**
 * تشغيل التقييم: يحسب كل الأساليب المتاحة، يرجّحها حسب المرحلة،
 * ثم يحوّل من قيمة المنشأة إلى قيمة حقوق الملكية ويطبّق خصمي التسويق والسيطرة.
 */
export function runValuation(input: ValuationInput, opts?: { completeness?: number }): ValuationResult {
  const stage = (input.stage ?? 'seed') as Stage;
  const methods: MethodResult[] = [scorecard(input), berkus(input), rfs(input), vcMethod(input), dcf(input), multiples(input)];

  const hasRevenue = input.revenue > 0;
  for (const m of methods) {
    if (m.key === 'berkus' && (stage !== 'idea' && stage !== 'seed')) {
      m.applied = false;
      m.notes = ['تُطبَّق Berkus على مرحلة الفكرة/البذرة فقط'];
    }
    if ((m.key === 'vc' || m.key === 'dcf') && !hasRevenue) {
      m.applied = false;
      m.value = null;
      m.notes = ['تحتاج إيرادًا تاريخيًا موجبًا'];
    }
    if (m.value !== null && m.value <= 0) {
      m.applied = false;
    }
  }

  const stageWeights: Record<string, number> = P.weights[stage] ?? P.weights.seed;
  let weightSum = 0;
  for (const m of methods) {
    m.weight = m.applied && m.value !== null && m.value > 0 ? safe(stageWeights[m.key], 0) : 0;
    weightSum += m.weight;
  }
  if (weightSum === 0) {
    // احتياط: وزّع بالتساوي على المتاح
    const available = methods.filter((m) => m.applied && m.value !== null && (m.value as number) > 0);
    available.forEach((m) => (m.weight = 1 / Math.max(1, available.length)));
    weightSum = available.length ? 1 : 0;
  }
  for (const m of methods) if (weightSum > 0) m.weight = m.weight / weightSum;

  const weightedEv = methods.reduce((acc, m) => acc + (m.applied && m.value !== null ? m.value * m.weight : 0), 0);

  const cash = safe(input.cash, 0);
  const debt = safe(input.debt, 0);
  const equityRaw = Math.max(0, weightedEv + cash - debt);

  const stake = input.stake === 'control' ? 'control' : 'minority';
  const dlom = safe(P.discounts.dlom[stake], safe(M.dlom?.[stake], 0.2));
  const dloc = safe(P.discounts.dloc[stake], safe(M.dloc?.[stake], 0.1));
  const equityValue = equityRaw * (1 - dlom) * (1 - dloc);

  const completeness = clamp(safe(opts?.completeness, 1), 0, 1);
  const rangePct = clamp(P.range.basePct + P.range.completenessPenalty * (1 - completeness), P.range.basePct, P.range.maxPct);

  const investment = Math.max(0, safe(input.investment, 0));
  const preMoney = equityValue;
  const postMoney = preMoney + investment;
  const investorStakePct = postMoney > 0 ? investment / postMoney : null;

  const shares = safe(input.sharesOutstanding, 0);
  const sharePrice = shares > 0 ? preMoney / shares : null;
  const waccUsed = methods.find((m) => m.key === 'dcf')?.applied ? computeWacc(input) : null;

  const drivers: string[] = [];
  if (hasRevenue) drivers.push(`إيراد ${Math.round(input.revenue).toLocaleString('ar-SA')} ر.س بنمو متوقع ${(safe(input.forecastGrowth, 0) * 100).toFixed(0)}%`);
  else drivers.push('شركة ما قبل الإيراد: الاعتماد على الفريق والسوق والمنتج');
  drivers.push(`هامش EBITDA المستهدف ${(safe(input.forecastEbitdaMargin, 0) * 100).toFixed(0)}%`);
  if (waccUsed) drivers.push(`WACC ${(waccUsed * 100).toFixed(1)}% يشمل علاوة الدولة والحجم والمرحلة`);
  drivers.push(`خصم التسويق ${(dlom * 100).toFixed(0)}% وخصم السيطرة ${(dloc * 100).toFixed(0)}% لحصة ${stake === 'control' ? 'مسيطرة' : 'أقلية'}`);

  const notes: string[] = [];
  if (!hasRevenue) notes.push('لا إيراد تاريخي: استُبعدت DCF وVC والمضاعفات، واعتمد التقييم على Scorecard/Berkus/RFS.');
  if (weightSum === 0) notes.push('تعذر ترجيح الأساليب — راجع المدخلات.');
  if (completeness < 0.7) notes.push('نسبة إكمال الأجوبة أقل من 70%، فاتسع نطاق التقييم.');
  if (input.taxRate !== undefined) notes.push(`معدل الضريبة/الزكاة المطبق ${(input.taxRate * 100).toFixed(1)}% حسب النظام المختار`);
  if (input.expectedPreMoney && input.expectedPreMoney > 0) {
    const gap = (preMoney - input.expectedPreMoney) / input.expectedPreMoney;
    notes.push(
      `التقييم السابق قبل الجولة ${Math.round(input.expectedPreMoney).toLocaleString('ar-SA')} ر.س — تقديرنا الحالي ${Math.round(preMoney).toLocaleString('ar-SA')} ر.س (${gap >= 0 ? '+' : ''}${(gap * 100).toFixed(0)}%)`,
    );
  }
  if (investorStakePct !== null && investorStakePct > 0.5) {
    notes.push(`مبلغ الجولة يمنح المستثمر ${(investorStakePct * 100).toFixed(0)}% — نسبة مرتفعة لبذرة، وتحتاج جذبًا أقوى أو مبلغًا أقل`);
  }

  return {
    currency: input.stake === 'control' ? 'SAR' : 'SAR',
    asOf: P.asOf,
    companyName: input.companyName,
    country: input.country,
    sector: input.sector,
    stage,
    methods,
    weightedEv,
    equityValue,
    valueLow: equityValue * (1 - rangePct),
    valueMid: equityValue,
    valueHigh: equityValue * (1 + rangePct),
    investment,
    preMoney,
    postMoney,
    investorStakePct,
    sharePrice,
    wacc: waccUsed,
    completeness,
    rangePct,
    drivers,
    notes,
    disclaimer: P.disclaimer,
  };
}
