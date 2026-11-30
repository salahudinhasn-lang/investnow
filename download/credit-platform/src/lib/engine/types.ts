/**
 * أنواع محرك التصنيف الائتماني — مكتبة نقية بلا أي اعتماد على الواجهة أو قاعدة البيانات.
 * كل الأرقام (أوزان/حدود/معاملات) تُقرأ من حزمة السياسة PolicyBundle المصدَّرة من الإعدادات —
 * لا أرقام ثابتة في الشيفرة.
 */

// ============ القوائم المالية ============

/** حقل مالي واحد (قيمة رقمية أو فارغة) */
export type Field = number | null;

/** قائمة مالية لسنة واحدة (تاريخية أو توقعات) — حقول قالب Spreading V25 */
export interface Statement {
  year: number;
  /** رمز العمود E/F/G... أو C/D/E للتوقعات */
  label: string;
  /** مدققة / غير مدققة / توقعات الشركة */
  sourceType: string;
  rev: Field; cogs: Field; sga: Field; da: Field; other: Field; int: Field; tax: Field;
  cash: Field; sti: Field; ar: Field; inv: Field; oca: Field; nfa: Field; onca: Field;
  ap: Field; std: Field; cltd: Field; ocl: Field; ltd: Field; oncl: Field;
  cap: Field; re: Field;
  cfo: Field; capex: Field; prin: Field; div: Field; neweq: Field; newdebt: Field;
}

// ============ السياسة ============

export type Stage = 'ناشئة' | 'نمو' | 'ناضجة';
export type AxisKey = 'hist' | 'fut' | 'mgt' | 'perf' | 'cred' | 'leg';
export const AXIS_KEYS: AxisKey[] = ['hist', 'fut', 'mgt', 'perf', 'cred', 'leg'];

export interface AxisWeights { hist: number; fut: number; mgt: number; perf: number; cred: number; leg: number }

export interface StagePolicy {
  method: string;               // «آلي من النمو» أو «يدوي»
  metric: string;               // «آخر سنة» أو «CAGR»
  histWeight: number;
  forecastWeight: number;
  forecastCap: number;          // سقف التفاؤل: التاريخي + قيمة
  t1: number;                   // حد ناشئة
  t2: number;                   // حد نمو
  shortHistory: boolean;
  minYears: number;
  axesMode: string;             // «حسب المرحلة» أو «ثابتة»
  fixedSet: string;             // «أ» أو «ب» عند الثابتة
}

export interface VolatilityPolicy {
  weights3: number[];
  weights2: number[];
  tiers: number[];              // حدود الشرائح [0.15, 0.3, 0.6]
  discount: number[];           // الخصم لكل شريحة [0, 0.5, 1, 2]
  cap3: number; cap2: number; cap1: number;
  metric: string;               // انحراف المجتمع / انحراف العينة / حول خط الاتجاه / المدى النسبي
  improveExempt: boolean;
  shortHistory: number[];       // [0, 1, 2]
  internalData: number;         // خصم البيانات الداخلية
  minGrade: number;
}

export interface ConfidenceTier { upTo: number; coeff: number }

export interface ForecastPolicy {
  volApply: boolean;
  weights: number[];            // أوزان سنوات التوقع (الأولى أعلى)
  confidence: ConfidenceTier[];
  /** المعامل الافتراضي للفجوات فوق آخر حد */
  confidenceDefault: number;
  noHistory: number;            // معامل الثقة بلا تاريخ
  reference: number;            // درجة المرجع بلا تاريخ
  gapCare: number;              // فجوة التفاؤل لبوابة تحليل أعمق
}

export interface DataGapPolicy {
  mech: string;                 // «إعادة توزيع الوزن» / «درجة ثابتة» / «نقل الوزن للنوعي»
  fixedGrade: number;
  minHist: number;              // أدنى تغطية بيانات للمحور المالي
}

export interface GatesPolicy {
  accept: number;
  conditional: number;
  cap: number;                  // 4.49 عند الإيقاف النهائي
  minCov: number;               // أدنى تغطية تحقق لكل محور
  minDoc: number;               // أدنى تغطية مستندات
  hmGrade: number;              // الدرجة التي دونها يُعدّ بند H/M
  hmWeight: number;             // حد الوزن الإجمالي لبنود H/M
  hmAction: string;             // «مراجعة لجنة الائتمان» أو «رفض مباشر»
  impH: number;                 // وزن H
  impM: number;                 // وزن M
  stageOn: boolean;
  cfoRule: string;              // «أ» أو «ب» لقاعدة التدفق السالب
  haltFix: string;              // «ملغى» — إيقاف حتى التصحيح أُلغي
  pdCommittee: number;          // حد احتمالية التعثر للجنة
  npTol: number;                // سماح مطابقة صافي الربح
  weakGrade: number;            // درجة «الضعف» لبنود اللجنة بلا عمود عناية
  careWeight: number;           // حد وزن المؤشر لتصعيد عنايته للجنة (3%)
}

export interface ProformaPolicy {
  on: boolean;
  rate: number;                 // سعر الفائدة المفترض
  stopDscr: number; careDscr: number;
  stopIcr: number; careIcr: number;
  careCr: number; careSg: number; careAp: number;
  fdscr: number; ficr: number;  // أدنى DSCR/ICR متوقع
  ndMat: number;                // أهمية الاقتراض الجديد
  divMat: number;               // أهمية التوزيعات
  detGap: number;               // فجوة التدهور الحديث (درجات)
  ltmTol: number; growthMax: number;
  concW: number;                // أكبر وزن منفرد
  satThr: number;               // نسبة التشبع
  secLo: number; secHi: number; // تقييد معامل القطاع
  cagrSrc: string;
  docLink: boolean;
  docLinkMode: string;          // «primary» أو «strict»
  cashtol: number;              // سماح مطابقة النقد (من الإيراد)
  baltol: number;               // سماح فرق الميزانية (ريال)
}

export interface AgingTriggerPolicy {
  arDays: number; apDays: number; invDays: number;
  balToFin: number; balToAct: number;
  concCust: number; concSupp: number; concInv: number;
}

/** قاعدة بوابة مؤشر مالي (قسم 8.4) — بيانات لا شيفرة */
export interface IndicatorGateRule {
  type: 'value' | 'grade' | 'value_and_grade' | 'value_or_grade';
  /** حد القيمة: عناية إذا كانت القيمة أدنى من الحد (أو أعلى عند gt) */
  value?: number;
  gt?: boolean;                 // العناية إذا كانت القيمة أكبر من الحد (أيام الدائنين)
  grade?: number;               // حد الدرجة: عناية إذا الدرجة ≤ الحد
}

export interface PolicyBundle {
  stage: StagePolicy;
  axes: { nascent: AxisWeights; growth: AxisWeights; mature: AxisWeights; fixedA: AxisWeights; fixedB: AxisWeights };
  volatility: VolatilityPolicy;
  forecast: ForecastPolicy;
  dataGap: DataGapPolicy;
  gates: GatesPolicy;
  proforma: ProformaPolicy;
  agingTriggers: AgingTriggerPolicy;
  /** معاملات المراحل لكل سؤال (جدول 3.3) — بيانات من الإعدادات */
  stageCoeffs: Record<string, { nascent: number; growth: number; mature: number }>;
  /** بوابات المؤشرات المالية (جدول 8.4) — بيانات من الإعدادات */
  indicatorGates: Record<string, { care?: IndicatorGateRule; stop?: IndicatorGateRule }>;
}

// ============ البيانات المرجعية ============

export interface QuestionDef {
  id: number;
  section: string;              // المحور النوعي
  question: string;
  weight: number;
  care: number;                 // عناية عند الدرجة ≤ (0 = لا يوجد)
  stop: number;                 // إيقاف عند الدرجة ≤ (0 = لا يوجد)
  sectorRef: string;
  stageRef: string;
  volatility: string;
  evidence: string;
}

export interface OptionDef { grade: number; label: string; desc: string | null }

export interface IndicatorDef {
  id: number;                   // 65–83 تاريخي، 84–102 متوقع
  key: string;
  name: string;
  weight: number;
  importance: boolean;          // نعم = H/M
  sectorRef: boolean;
  stageRef: boolean;
  volatility: boolean;
  evidence: string;
  scope: 'hist' | 'forecast';
}

export interface ScoreRow { index: number; name: string | null; direction: 1 | -1 | null; cuts: (number | null)[] }
export interface ScoreTable { variant: string; rows: ScoreRow[] }

export interface DocumentLink { kind: 'q' | 'h' | 'f'; id: number }
export interface DocumentDef { name: string; links: DocumentLink[] }

export interface SectorRefRow {
  sector: string;
  indicatorKey: string;
  sectorValue: number;
  marketValue: number;
  note?: string;
}

export interface ReferenceData {
  questions: QuestionDef[];
  options: Record<string, OptionDef[]>;
  indicators: { hist: IndicatorDef[]; forecast: IndicatorDef[] };
  tables: { hist: ScoreTable; forecast: ScoreTable };
  documents: DocumentDef[];
  sectors: string[];
  stages: string[];
  /** متغير الجداول: «مواءمة السياسة» أو «الأصل» */
  tableVariant: 'hist' | 'forecast';
  variantName: string;
}

// ============ المدخلات ============

export interface CompanyData {
  name: string;
  commercialRegister: string;
  sector: string;
  /** طريقة تحديد المرحلة: «آلي من النمو» أو «يدوي» */
  stageMethod: string;
  stageManual: Stage | null;
  goingConcernDoubt: string;
  defaultProbability: number | null;
  topCustomer: number | null;
  top3Customers: number | null;
  topSupplier: number | null;
  ltmRevenue: number | null;
  ltmPrevRevenue: number | null;
}

export interface ApplicationData {
  type: string;                 // «تمويل دين» / «استثمار» / «مختلط»
  amount: number | null;
  tenorMonths: number | null;
  uses: string;
  collateralType: string;
  collateralValue: number | null;
  financingInForecast: boolean;
  /** بوابات الرفض المباشر اليدوية — نتائج فحص الالتزام */
  nogoFlags: Record<string, boolean>;
  /** بوابات يدوية معلّقة (لم تُنجز) */
  pendingManualChecks: string[];
}

export interface AnswerRow {
  questionId: number;
  answer: string | null;
  applicable: boolean;          // منطبق / غير منطبق
  verification: 'متحقق' | 'جزئي' | 'غير متحقق';
  justification?: string | null;
  documentName?: string | null;
}

export type DocumentStatus = 'مستلم' | 'جزئي' | 'مفقود' | 'غير منطبق';

export interface AgingRow {
  kind: 'مدينة' | 'دائنة' | 'مخزون';
  requested: boolean;
  status: 'مطلوب' | 'مستلم' | 'مغلق' | 'معفى' | 'لا يطلب';
  closed: boolean;
  qualityResult?: string | null;
}

export interface EngineInput {
  company: CompanyData;
  application: ApplicationData;
  hist: Statement[];
  forecast: Statement[];
  answers: AnswerRow[];
  documents: Record<string, DocumentStatus>;
  agings: AgingRow[];
  policy: PolicyBundle;
  reference: ReferenceData;
  sectorRefs: SectorRefRow[];
}

// ============ المخرجات الوسيطة ============

export interface IndicatorYearValue { year: number; value: number | null }

export interface HistIndicatorScore {
  id: number; key: string; name: string; weight: number; importance: boolean;
  values: IndicatorYearValue[];
  baseline: number | null;
  rawGrade: number | null;
  volatility: number | null;
  volatilityDiscount: number;
  improvementExempt: boolean;
  shortHistoryDiscount: number;
  internalDataDiscount: number;
  finalGrade: number | null;
  sectorCoef: number | null;
  careStatus: string | null;    // من الدرجة الخام
  verification: number;         // معامل التحقق 0/0.5/1
  scoreable: boolean;
  proformaApplied: boolean;
  proformaGrade: number | null;
  computed: boolean;
  notes: string[];
}

export interface ForecastIndicatorScore {
  id: number; key: string; name: string; weight: number; importance: boolean;
  values: IndicatorYearValue[];
  baseline: number | null;
  rawGrade: number | null;
  referenceGrade: number | null;
  confidence: number | null;
  optimismGap: number | null;
  adjustedGrade: number | null;
  volatilityDiscount: number;
  finalGrade: number | null;
  sectorCoef: number | null;
  careStatus: string | null;
  verification: number;
  scoreable: boolean;
  computed: boolean;
  notes: string[];
}

export interface StageStep {
  histGrowth: number | null;
  forecastGrowthRaw: number | null;
  forecastCapApplied: number | null;
  forecastGrowthApproved: number | null;
  histWeightUsed: number | null;
  forecastWeightUsed: number | null;
  weightedGrowth: number | null;
  stage: Stage;
  basis: string;                // أساس التصنيف
  shortHistoryTriggered: boolean;
  manualOverride: boolean;
}

export interface ActivationRow {
  questionId: number;
  section: string;
  weight: number;
  coeff: { nascent: number; growth: number; mature: number };
  activeCoeff: number;
  active: boolean;
  effWeight: number | null;     // بعد إعادة التوزيع داخل المحور
  answered: boolean;
  applicable: boolean;
  grade: number | null;
  answerVerification: number;
  docVerification: number;
  verification: number;         // الفعّال = الأدنى
  importance: 'H' | 'M' | 'L';
  justificationMissing: boolean;
}

export interface AxisResult {
  key: AxisKey;
  name: string;
  weight: number;               // وزن المحور الفعال
  score: number | null;
  verificationCoverage: number | null;
  dataCoverage: number | null;  // للمحاور المالية
  itemsCount: number;
  scoredCount: number;
}

export interface Reason {
  key: string;                  // مفتاح فريد لمنع العد المزدوج
  title: string;
  detail: string;
  impact: number;
  source: 'بوابة' | 'سؤال' | 'مؤشر' | 'فحص' | 'مستند' | 'سياسة';
  sourceId: string;
  itemNo?: string;
  action: string;
  level: number;                // مستوى هرم القرار الذي يولّده
}

export interface GateResult {
  key: string;
  category: 'NO_GO' | 'HALT' | 'CARE' | 'COMMITTEE' | 'CONDITIONAL' | 'DEEPER';
  title: string;
  origin: 'آلي' | 'يدوي';
  kind: 'مستقلة' | 'مشتقة';
  triggered: boolean;
  sourceId?: string;
}

export interface CheckResult {
  key: string;
  name: string;
  severity: 'إيقاف' | 'تنبيه' | 'استكمال';
  passed: boolean;
  detail: string;
  pending: boolean;             // فحص يدوي معلّق
}

export type DecisionLevel =
  | 'توقف'
  | 'رفض مباشر (No-Go)'
  | 'رفض — إيقاف نهائي'
  | 'مراجعة لجنة الائتمان (قاعدة H/M)'
  | 'استكمال البيانات/التحقق'
  | 'مراجعة لجنة الائتمان'
  | 'تحليل أعمق مطلوب'
  | 'قبول'
  | 'قبول بشروط'
  | 'رفض';

export interface DecisionOut {
  level: DecisionLevel | 'لا قرار';
  recommendation: string;
  score: number | null;
  scoreLabel: 'معتمدة' | 'غير معتمدة';
  decisiveReason: Reason | null;
  reasons: Reason[];            // حتى 15 مرتبة بالأثر
  blockedBy: string[];          // أسباب منع إصدار القرار
}

export interface ProformaOut {
  applied: boolean;
  rate: number;
  annualPayment: number | null;
  years: number | null;
  values: { lev: number | null; gear: number | null; icr: number | null; dscr: number | null };
  grades: { lev: number | null; gear: number | null; icr: number | null; dscr: number | null };
  notes: string[];
}

export interface SectorOut {
  applied: boolean;
  sector: string;
  coefficients: Record<string, number>;
  notes: string[];
}

export interface EngineOutput {
  indicators: {
    histPerYear: Record<string, IndicatorYearValue[]>;
    forecastPerYear: Record<string, IndicatorYearValue[]>;
  };
  stage: StageStep;
  weights: Record<AxisKey, number>;
  activation: ActivationRow[];
  activeQuestionsCount: number;
  excludedQuestions: { questionId: number; reason: string }[];
  histScores: HistIndicatorScore[];
  forecastScores: ForecastIndicatorScore[];
  proforma: ProformaOut;
  sector: SectorOut;
  axes: AxisResult[];
  totalScore: number | null;
  gates: GateResult[];
  checks: CheckResult[];
  reasons: Reason[];
  decision: DecisionOut;
  hmRule: { triggered: boolean; weightBelow: number; threshold: number; action: string };
  agingRequests: { kind: string; triggered: boolean; triggerReasons: string[]; closed: boolean }[];
  engineVersion: string;
}
