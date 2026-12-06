/**
 * طبقة الاشتقاق: تحوّل الأجوبة الموضوعية (عدد مؤسسين، خبرة، churn، تركّز عملاء…)
 * إلى مدخلات المحرك: درجات 1–5 لعوامل بطاقة الأداء، عوامل Berkus 0–1، وعوامل مخاطر −2..+2.
 *
 * كل الدوال نقية وقابلة للاختبار، ولا تعتمد على الواجهة.
 */

export type Bag = Record<string, unknown>;

const n = (v: unknown, fb = 0): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const x = Number(v.replace(/[,\s]/g, ''));
    return Number.isFinite(x) ? x : fb;
  }
  return fb;
};

const clamp = (v: number, lo = 1, hi = 5) => Math.min(hi, Math.max(lo, v));
const has = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
const arr = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);

/** درجة الفريق 1–5 */
export function teamScore(a: Bag): number {
  let s = 2.4;
  const years = n(a.sector_experience_years, 0);
  if (years >= 10) s += 1;
  else if (years >= 5) s += 0.7;
  else if (years >= 2) s += 0.35;

  const prior = String(a.prior_startup ?? 'none');
  if (prior === 'exit' || prior === 'ipo') s += 0.8;
  else if (prior === 'startup') s += 0.4;

  const roles = arr(a.role_coverage).length;
  if (roles >= 4) s += 0.5;
  else if (roles === 3) s += 0.3;
  else if (roles === 2) s += 0.1;

  if (n(a.founders_count, 1) >= 2) s += 0.2;
  if (n(a.advisors_count, 0) >= 2) s += 0.1;

  const employees = n(a.employees_count, 0);
  if (employees >= 25) s += 0.35;
  else if (employees >= 8) s += 0.2;

  const founded = n(a.founded_year, 0);
  if (founded > 1900) {
    const age = new Date().getFullYear() - founded;
    if (age >= 3) s += 0.15;
  }

  const turnover = n(a.turnover_rate, 0);
  if (turnover > 30) s -= 0.5;
  else if (turnover > 15) s -= 0.25;

  const dep = n(a.founder_dependency, 0);
  if (dep >= 5) s -= 0.5;
  else if (dep === 4) s -= 0.25;

  return clamp(s);
}

/** درجة السوق 1–5 */
export function marketScore(a: Bag): number {
  let s = 2.4;
  const g = n(a.market_growth, 0);
  if (g >= 30) s += 0.9;
  else if (g >= 15) s += 0.6;
  else if (g >= 5) s += 0.3;
  else if (g < 0) s -= 0.5;

  const tam = n(a.tam, 0);
  if (tam >= 5_000_000_000) s += 0.6;
  else if (tam >= 1_000_000_000) s += 0.4;
  else if (tam >= 200_000_000) s += 0.2;
  else if (tam > 0 && tam < 50_000_000) s -= 0.4;

  const ci = n(a.competition_intensity, 3);
  s += (3 - ci) * 0.3;

  const cycle = n(a.sales_cycle_months, 0);
  if (cycle > 0 && cycle <= 3) s += 0.25;
  else if (cycle > 12) s -= 0.3;

  // جودة تعريف السوق: SAM أصغر من TAM، وSOM أصغر من SAM
  const sam = n(a.sam, 0);
  const som = n(a.som, 0);
  if (sam > 0 && sam < tam) s += 0.1;
  if (som > 0 && (sam === 0 || som < sam)) s += 0.15;

  const share = n(a.market_share, 0);
  if (share >= 3) s += 0.2;
  else if (share > 0 && share < 0.5) s -= 0.1;

  return clamp(s);
}

/** درجة المنتج/التقنية 1–5 */
export function productScore(a: Bag): number {
  let s = 2.3;
  const readiness = String(a.product_readiness ?? '');
  if (readiness === 'production' || readiness === 'scale') s += 1;
  else if (readiness === 'mvp') s += 0.6;
  else if (readiness === 'prototype') s += 0.3;

  const own = String(a.tech_ownership ?? '');
  if (own === 'owned') s += 0.6;
  else if (own === 'licensed') s += 0.2;
  else if (own === 'open_source') s += 0.1;
  else if (own === 'outsourced') s -= 0.2;
  else if (own === 'none') s -= 0.6;

  const ip = String(a.ip_status ?? 'none');
  if (ip === 'granted') s += 0.5;
  else if (ip === 'pending') s += 0.3;
  else if (ip === 'trademark') s += 0.15;

  const licenses = arr(a.regulatory_licenses);
  if (licenses.length > 0 && !licenses.includes('none')) s += 0.35;

  s += (n(a.scalability, 3) - 3) * 0.25;

  // قابلية التقليد: تكلفة إعادة البناء مقابل الإيراد الحالي
  const replication = n(a.replication_cost, 0);
  const revenue = n(a.revenue_ttm, 0);
  if (replication > 0 && revenue > 0) {
    const ratio = replication / revenue;
    if (ratio >= 5) s += 0.4;
    else if (ratio >= 2) s += 0.2;
    else if (ratio < 0.5) s -= 0.2;
  }
  return clamp(s);
}

/** درجة المنافسة/التموضع 1–5 (الأعلى أفضل) */
export function competitionScore(a: Bag): number {
  let s = 2.4;
  s += (n(a.differentiation, 3) - 3) * 0.45;
  const comp = n(a.direct_competitors, 0);
  if (comp <= 2) s += 0.55;
  else if (comp <= 5) s += 0.2;
  else if (comp <= 10) s -= 0.2;
  else s -= 0.5;

  s += (n(a.network_effect, 3) - 3) * 0.25;
  s += (n(a.switching_cost, 3) - 3) * 0.25;

  const copy = n(a.copy_time_months, 0);
  if (copy >= 18) s += 0.4;
  else if (copy >= 12) s += 0.2;
  else if (copy > 0 && copy < 6) s -= 0.3;

  const barriers = n(a.entry_barriers, 0);
  if (barriers > 0) s += (barriers - 3) * 0.15;

  if (a.regulatory_advantage === true) s += 0.3;

  return clamp(s);
}

/** درجة الجذب والتسويق 1–5 */
export function marketingScore(a: Bag): number {
  let s = 2.4;
  const growth = n(a.customer_growth, 0);
  if (growth >= 10) s += 0.8;
  else if (growth >= 5) s += 0.5;
  else if (growth >= 2) s += 0.25;
  else if (growth < 0) s -= 0.5;

  const cac = n(a.cac, 0);
  const ltv = n(a.ltv, 0);
  if (cac > 0 && ltv > 0) {
    const ratio = ltv / cac;
    if (ratio >= 3) s += 0.7;
    else if (ratio >= 2) s += 0.4;
    else if (ratio < 1) s -= 0.6;
  }

  const conv = n(a.conversion_rate, 0);
  if (conv >= 5) s += 0.25;
  else if (conv >= 2) s += 0.1;

  const sp = String(a.social_proof ?? 'none');
  if (sp === 'contracts') s += 0.3;
  else if (sp === 'references') s += 0.2;
  else if (sp === 'reviews') s += 0.1;

  // جودة الإيراد: اشتراكي، ومدة عقد، وفقدان عملاء
  const recurring = n(a.recurring_revenue_share, 0);
  if (recurring >= 70) s += 0.3;
  else if (recurring >= 40) s += 0.15;

  const churn = n(a.churn, -1);
  if (churn >= 0 && churn <= 5) s += 0.25;
  else if (churn > 15) s -= 0.35;

  if (n(a.contract_length_months, 0) >= 12) s += 0.2;

  return clamp(s);
}

/** درجة كفاية التمويل 1–5 (الأعلى = حاجة أقل للتمويل) */
export function fundingNeedScore(a: Bag): number {
  let s = 3;
  const runway = n(a.runway_months, 0);
  if (runway >= 24) s += 0.8;
  else if (runway >= 12) s += 0.4;
  else if (runway > 0 && runway < 6) s -= 0.7;
  else if (runway > 0 && runway < 12) s -= 0.3;

  if (a.next_round === true) s -= 0.3;

  const raised = n(a.total_raised, 0);
  const raise = n(a.raise_amount, 0);
  if (raised > 0 && raise > 0 && raised >= raise) s += 0.2;

  return clamp(s);
}

/** العوامل الخمسة لطريقة Berkus (0–1) */
export function berkusFactors(a: Bag): Record<string, number> {
  const readiness = String(a.product_readiness ?? 'idea');
  const ideaMap: Record<string, number> = { idea: 0.3, prototype: 0.6, mvp: 0.85, production: 1, scale: 1 };
  const protoMap: Record<string, number> = { idea: 0, prototype: 0.7, mvp: 1, production: 1, scale: 1 };

  const partnerships = arr(a.partnerships);
  let rel = 0;
  if (partnerships.includes('signed')) rel = 1;
  else if (partnerships.includes('pilot')) rel = 0.65;
  else if (partnerships.includes('negotiation')) rel = 0.35;
  if (String(a.social_proof) === 'contracts') rel = Math.max(rel, 0.8);

  const customers = n(a.active_customers, 0);
  const revenue = n(a.revenue_ttm, 0);
  let sales = 0;
  if (customers >= 20) sales = 1;
  else if (customers >= 5) sales = 0.7;
  else if (customers >= 1) sales = 0.4;
  else if (revenue > 0) sales = 0.5;

  return {
    berkus_idea: ideaMap[readiness] ?? 0.3,
    berkus_prototype: protoMap[readiness] ?? 0,
    berkus_team: clamp(teamScore(a)) / 5,
    berkus_relationships: rel,
    berkus_sales: sales,
  };
}

/** عوامل المخاطر الاثنا عشر (−2..+2)، الأعلى أفضل للمشروع */
export function riskFactors(a: Bag, stage: string): Record<string, number> {
  const inv = (v: unknown) => {
    if (!has(v)) return 0;
    return 3 - clamp(n(v, 3), 1, 5); // 1 مخاطرة منخفضة ⇒ +2
  };

  const stageScore = { idea: -1.5, seed: -1, early: 0, growth: 0.75, mature: 1.5 }[stage] ?? 0;

  const concentration = n(a.top3_concentration, 0);
  const sales = concentration >= 70 ? -1.5 : concentration >= 40 ? -0.75 : concentration > 0 && concentration < 20 ? 0.75 : 0;

  const disputes = a.legal_disputes;
  const litigation = disputes === true ? -2 : disputes === false ? 1 : 0;

  const governance = arr(a.governance_readiness);
  const reputation = has(a.brand_strength) ? clamp(n(a.brand_strength, 3) - 3, -2, 2) : 0;

  return {
    // الإدارة: مخاطر الشخص الرئيسي وتعقيد التنفيذ، مع مكافأة على مجلس إدارة
    rfs_management: (inv(a.key_person_risk) + inv(a.execution_risk)) / 2 + (governance.includes('board') ? 0.5 : 0),
    rfs_stage: stageScore,
    rfs_legislation: inv(a.regulatory_risk),
    rfs_manufacturing: has(a.supplier_dependency) ? (n(a.supplier_dependency, 0) > 50 ? -1 : 0.5) : 0,
    // المخاطر التجارية: تركّز العملاء + خطر التركّز المُصرّح به
    rfs_sales: (sales + inv(a.concentration_risk)) / 2,
    rfs_marketing: inv(a.market_risk),
    rfs_competition: inv(a.competition_risk),
    rfs_technology: inv(a.technology_risk),
    rfs_litigation: litigation,
    // المخاطر الدولية: جيوسياسية + عملة
    rfs_international: (inv(a.geopolitical_risk) + inv(a.currency_risk)) / 2,
    rfs_reputation: reputation,
    rfs_funding: inv(a.funding_liquidity_risk),
  };
}

/**
 * معدل الضريبة/الزكاة الفعلي من النظام المختار.
 * الزكاة 2.5% على الوعاء الزكوي وتُقارب هنا كنسبة من الأرباح؛ المختلط يأخذ 20% على الجزء الأجنبي.
 */
export function taxRateFor(a: Bag, countryTax: number): number {
  const regime = String(a.tax_regime ?? 'unknown');
  if (regime === 'zakat') return 0.025;
  if (regime === 'income_tax_20') return 0.2;
  if (regime === 'mixed') return 0.2;
  if (regime === 'exempt') return 0;
  return countryTax;
}

/** معامل جودة الإيراد 0.6–1.3 (متكرر، مدة عقد، churn، نموذج العمل) */
export function revenueQuality(a: Bag): number {
  let q = 0.9;
  const recurring = clamp(n(a.recurring_revenue_share, 0) / 100, 0, 1);
  if (recurring > 0) q += recurring * 0.25;

  const churn = n(a.churn, 0);
  if (churn > 0) q -= Math.min(0.25, (churn / 100) * 1.2);

  if (n(a.contract_length_months, 0) >= 12) q += 0.08;

  const model = String(a.revenue_model ?? '');
  if (model === 'services') q -= 0.12;
  else if (model === 'subscription' || model === 'license') q += 0.06;

  return Math.min(1.3, Math.max(0.6, q));
}

/** capex كنسبة من الإيراد من القوائم الفعلية، مع حد أدنى/أعلى معقول */
export function capexRatio(a: Bag, revenue: number, fallback?: number): number | undefined {
  const capex = n(a.capex_ttm, 0);
  if (capex > 0 && revenue > 0) return Math.min(0.25, Math.max(0.005, capex / revenue));
  return fallback;
}

/** رأس المال العامل كنسبة من الإيراد من القوائم الفعلية */
export function nwcRatio(a: Bag, revenue: number, fallback?: number): number | undefined {
  const wc = n(a.working_capital, 0);
  if (wc > 0 && revenue > 0) return Math.min(0.4, Math.max(0, wc / revenue));
  return fallback;
}

/** عمر الشركة بالسنوات من سنة التأسيس */
export function companyAge(a: Bag): number {
  const founded = n(a.founded_year, 0);
  if (founded < 1900) return 0;
  return Math.max(0, new Date().getFullYear() - founded);
}

/** تحويلات المرجع: الدولة والمرحلة والقطاع */
export const COUNTRY_CODE: Record<string, string> = { sa: 'SA', ae: 'AE', qa: 'QA', kw: 'KW', bh: 'BH', om: 'OM' };

export const STAGE_MAP: Record<string, string> = {
  idea: 'idea',
  pre_seed: 'seed',
  seed: 'seed',
  series_a: 'early',
  series_b: 'growth',
  growth: 'growth',
  mature: 'mature',
};

export const SECTOR_MAP: Record<string, string> = {
  software: 'tech',
  fintech: 'fintech',
  business_services: 'services',
  retail: 'retail',
  wholesale: 'retail',
  hospitality: 'services',
  healthcare: 'healthcare',
  education: 'education',
  real_estate: 'real_estate',
  logistics: 'logistics',
  construction: 'construction',
  building_materials: 'manufacturing',
  food_manufacturing: 'food_beverage',
  packaging: 'manufacturing',
  metals: 'manufacturing',
  agriculture: 'food_beverage',
  energy_services: 'energy',
  other: 'services',
};
