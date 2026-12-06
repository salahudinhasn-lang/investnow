/**
 * أنواع أداة التقييم المالي.
 * الإدخال مبني على "حقول قانونية" ثابتة (لا تعتمد على معرّفات الأسئلة في الواجهة)،
 * والواجهة تربط كل سؤال بحقل عبر خاصية field في بنك الأسئلة.
 */

export type Stage = 'idea' | 'seed' | 'early' | 'growth' | 'mature';

export interface ValuationInput {
  companyName: string;
  country: string;
  sector: string;
  stage: Stage;
  revenue: number;
  revenueGrowth: number;
  grossMargin: number;
  ebitda: number;
  netIncome: number;
  cash: number;
  debt: number;
  forecastGrowth: number;
  forecastEbitdaMargin: number;
  terminalGrowth: number;
  investment: number;
  exitYears: number;
  exitMultiple?: number;
  sharesOutstanding?: number;
  stake: 'minority' | 'control';
  /** معدل الضريبة/الزكاة الفعلي المشتق من النظام الضريبي */
  taxRate?: number;
  /** معامل جودة الإيراد (0.6–1.3) من الاشتراكي وchurn ومدة العقد */
  revenueQuality?: number;
  /** capex كنسبة من الإيراد من القوائم الفعلية */
  capexPct?: number;
  /** رأس المال العامل كنسبة من الإيراد */
  nwcPct?: number;
  /** تقييم ما قبل الجولة الذي يتوقعه صاحب الشركة (للمقارنة) */
  expectedPreMoney?: number;
  /** عمر الشركة بالسنوات */
  companyAge?: number;
  /** درجات 1–5 لعوامل بطاقة الأداء */
  scores: Record<string, number>;
  /** عوامل Berkus بين 0 و1 */
  berkus: Record<string, number>;
  /** عوامل المخاطر −2..+2 */
  risks: Record<string, number>;
  raw?: Record<string, unknown>;
}

export interface MethodResult {
  key: 'scorecard' | 'berkus' | 'rfs' | 'vc' | 'dcf' | 'multiples';
  label: string;
  value: number | null;
  weight: number;
  applied: boolean;
  notes: string[];
}

export interface ValuationResult {
  currency: string;
  asOf: string;
  companyName: string;
  country: string;
  sector: string;
  stage: Stage;
  methods: MethodResult[];
  weightedEv: number;
  equityValue: number;
  valueLow: number;
  valueMid: number;
  valueHigh: number;
  investment: number;
  preMoney: number;
  postMoney: number;
  investorStakePct: number | null;
  sharePrice: number | null;
  wacc: number | null;
  completeness: number;
  rangePct: number;
  drivers: string[];
  notes: string[];
  disclaimer: string;
}

export interface CountryParam {
  name: string;
  currency: string;
  fxToSar: number;
  riskFreeRate: number;
  equityRiskPremium: number;
  countryRiskPremium: number;
  corporateTax: number;
  zakatRate?: number;
  vat?: number;
}

export interface SectorParam {
  label: string;
  beta: number;
  evEbitda: { low: number; mid: number; high: number };
  evRevenue: { low: number; mid: number; high: number };
  revenueGrowthAdj?: number;
  notes?: string;
}

export interface MarketData {
  asOf: string;
  baseCurrency: string;
  countries: Record<string, CountryParam>;
  sectors: Record<string, SectorParam>;
  stagePremia: Record<string, number>;
  sizePremium: Record<string, number>;
  survivalRates: Record<string, number>;
  dlom: Record<string, number>;
  dloc: Record<string, number>;
  exitMultiples: Record<string, number>;
}
