import fs from 'fs';
import path from 'path';
import {
  AxisWeights, ConfidenceTier, DocumentDef, DocumentLink, IndicatorDef, OptionDef, PolicyBundle,
  QuestionDef, ReferenceData, ScoreTable, SectorRefRow,
} from './types';

/**
 * تحميل البيانات المرجعية وحزمة السياسة الافتراضية — كل الأرقام من ملفات البيانات لا من الشيفرة.
 * المصادر: reference_data.json (المرفق، حقوله snake_case) + policy_extras.json (جداول 3.3 و7.1 و8.4
 * ومنهجية العمل). كل التحويلات صريحة.
 */

interface RawIndicator { id: number; key: string; name: string; weight: number; importance: string; sector_ref: string; stage_ref: string; volatility: boolean | string; evidence: string }
interface RawRow { index: number; name: string | null; direction: 1 | -1 | null; cuts: (number | null)[] }
interface RawRef {
  policy: {
    stage: Record<string, unknown>;
    axes: Record<string, Record<string, number>> & { nascent: Record<string, number>; growth: Record<string, number>; mature: Record<string, number> };
    volatility: Record<string, unknown>;
    forecast: Record<string, unknown>;
    data_gap: Record<string, unknown>;
    gates: Record<string, unknown>;
    proforma: Record<string, unknown>;
  };
  questions: Record<string, unknown>[];
  financial: { hist: RawIndicator[]; forecast: RawIndicator[] };
  documents: { name: string; links: [string, number][] }[];
  sectors: string[];
  stages: string[];
  demo: {
    company: Record<string, unknown>;
    financial: { hist: Record<string, Record<string, unknown>>; forecast: Record<string, Record<string, unknown>> };
    answers: Record<string, { answer: string; applicable: string; verification: string }>;
    documents: Record<string, string>;
    options: Record<string, { grade: number; label: string; desc: string | null }[]>;
    tables: Record<string, RawRow[]>;
  };
}
interface Extras {
  stageCoeffs: Record<string, { nascent: number; growth: number; mature: number }>;
  indicatorGates: PolicyBundle['indicatorGates'];
  agingTriggers: PolicyBundle['agingTriggers'];
  gatesExtras: { pdCommittee: number; npTol: number; weakGrade: number; careWeight: number };
  forecastWeights: number[];
  proformaExtras: { docLinkMode: string };
  sectorReferenceDefaults: { marketDefaults: Record<string, number>; sectors: Record<string, Record<string, number>>; note: string };
}

let cached: {
  referenceBase: Omit<ReferenceData, 'tables' | 'variantName' | 'tableVariant'>;
  defaultPolicy: PolicyBundle;
  demo: {
    company: RawRef['demo']['company'];
    hist: Record<string, Record<string, unknown>>;
    forecast: Record<string, Record<string, unknown>>;
    answers: RawRef['demo']['answers'];
    documentStates: Record<string, string>;
  };
  improvements: { no: number; decision: string; chosen: string; reason: string }[];
  pending: { key: string; title: string; note: string; status: string }[];
  raw: RawRef;
  extras: Extras;
} | null = null;

function dataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data'),
    path.resolve(__dirname, '../../../data'),
    path.resolve(__dirname, '../../../../data'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'reference_data.json'))) return c;
  }
  throw new Error('لم يُعثر على مجلد data/ (reference_data.json)');
}

const num = (v: unknown, d = 0): number => (typeof v === 'number' ? v : d);
const bool = (v: unknown, d = false): boolean => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);

export function loadAll() {
  if (cached) return cached;
  const dir = dataDir();
  const raw: RawRef = JSON.parse(fs.readFileSync(path.join(dir, 'reference_data.json'), 'utf8'));
  const extras: Extras = JSON.parse(fs.readFileSync(path.join(dir, 'policy_extras.json'), 'utf8'));
  const impFile = JSON.parse(fs.readFileSync(path.join(dir, 'improvements_and_pending.json'), 'utf8'));

  const questions: QuestionDef[] = raw.questions.map((q) => ({
    id: num(q.id), section: str(q.section), question: str(q.question), weight: num(q.weight),
    care: num(q.care), stop: num(q.stop),
    sectorRef: str(q.sector_ref), stageRef: str(q.stage_ref), volatility: str(q.volatility), evidence: str(q.evidence),
  }));
  const options: Record<string, OptionDef[]> = raw.demo.options;
  const mapIndicator = (d: RawIndicator, scope: 'hist' | 'forecast'): IndicatorDef => ({
    id: d.id, key: d.key, name: d.name, weight: d.weight,
    importance: d.importance === 'نعم', sectorRef: d.sector_ref === 'نعم',
    stageRef: d.stage_ref === 'نعم', volatility: d.volatility === true, evidence: d.evidence, scope,
  });
  const indicators = {
    hist: raw.financial.hist.map((d) => mapIndicator(d, 'hist')),
    forecast: raw.financial.forecast.map((d) => mapIndicator(d, 'forecast')),
  };
  const documents: DocumentDef[] = raw.documents.map((d) => ({
    name: d.name,
    links: d.links.map(([kind, id]) => ({ kind: kind as DocumentLink['kind'], id })),
  }));

  // ترجمة ثقة التوقعات من مصفوفة مسطحة [حد، معامل، حد، معامل، ...]
  const fcConf: number[] = (raw.policy.forecast.confidence as number[]) ?? [];
  const confidence: ConfidenceTier[] = [];
  for (let i = 0; i + 1 < fcConf.length; i += 2) confidence.push({ upTo: fcConf[i], coeff: fcConf[i + 1] });
  const confidenceDefault = fcConf.length % 2 === 1 ? fcConf[fcConf.length - 1] : 0.5;

  const ps = raw.policy.stage, pv = raw.policy.volatility, pf = raw.policy.forecast;
  const pd = raw.policy.data_gap, pg = raw.policy.gates, pp = raw.policy.proforma;
  const ax = raw.policy.axes;

  const defaultPolicy: PolicyBundle = {
    stage: {
      method: str(ps.method, 'آلي من النمو'),
      metric: str(ps.metric, 'آخر سنة'),
      histWeight: num(ps.hist_weight, 0.7),
      forecastWeight: num(ps.forecast_weight, 0.3),
      forecastCap: num(ps.forecast_cap, 0.25),
      t1: num(ps.t1, 0.4),
      t2: num(ps.t2, 0.1),
      shortHistory: bool(ps.short_history, true),
      minYears: num(ps.min_years, 2),
      axesMode: str(ps.axes_mode, 'حسب المرحلة'),
      fixedSet: 'أ',
    },
    axes: {
      nascent: { ...ax.nascent } as unknown as AxisWeights,
      growth: { ...ax.growth } as unknown as AxisWeights,
      mature: { ...ax.mature } as unknown as AxisWeights,
      fixedA: { hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.2, cred: 0.15, leg: 0.1 },
      fixedB: { hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.225, cred: 0.175, leg: 0.05 },
    },
    volatility: {
      weights3: (pv.weights3 as number[]) ?? [0.5, 0.3, 0.2],
      weights2: (pv.weights2 as number[]) ?? [0.6, 0.4],
      tiers: (pv.tiers as number[]) ?? [0.15, 0.3, 0.6],
      discount: (pv.discount as number[]) ?? [0, 0.5, 1, 2],
      cap3: num(pv.cap3, 2), cap2: num(pv.cap2, 1), cap1: num(pv.cap1, 0),
      metric: str(pv.metric, 'انحراف المجتمع'),
      improveExempt: bool(pv.improve_exempt, true),
      shortHistory: (pv.short_history as number[]) ?? [0, 1, 2],
      internalData: num(pv.internal_data, 0.5),
      minGrade: num(pv.min_grade, 1),
    },
    forecast: {
      volApply: bool(pf.vol_apply, true),
      weights: extras.forecastWeights ?? [0.5, 0.3, 0.2],
      confidence,
      noHistory: num(pf.no_history, 0.6),
      reference: num(pf.reference, 3),
      gapCare: num(pf.gap_care, 0.25),
      confidenceDefault,
    } as never,
    dataGap: {
      mech: str(pd.mech, 'إعادة توزيع الوزن'),
      fixedGrade: num(pd.fixed_grade, 2),
      minHist: num(pd.min_hist, 0.5),
    },
    gates: {
      accept: num(pg.accept, 6),
      conditional: num(pg.conditional, 4.5),
      cap: num(pg.cap, 4.49),
      minCov: num(pg.min_cov, 0.9),
      minDoc: num(pg.min_doc, 0.9),
      hmGrade: num(pg.hm_grade, 5),
      hmWeight: num(pg.hm_weight, 0.1),
      hmAction: str(pg.hm_action, 'مراجعة لجنة الائتمان'),
      impH: num(pg.imp_h, 0.08),
      impM: num(pg.imp_m, 0.04),
      stageOn: bool(pg.stage_on, true),
      cfoRule: str(pg.cfo_rule, 'أ'),
      haltFix: str(pg.halt_fix, 'ملغى'),
      pdCommittee: extras.gatesExtras.pdCommittee,
      npTol: extras.gatesExtras.npTol,
      weakGrade: extras.gatesExtras.weakGrade,
      careWeight: extras.gatesExtras.careWeight,
    },
    proforma: {
      on: bool(pp.on, true),
      rate: num(pp.rate, 0.08),
      stopDscr: num(pp.stop_dscr, 1), careDscr: num(pp.care_dscr, 1.25),
      stopIcr: num(pp.stop_icr, 1), careIcr: num(pp.care_icr, 1.5),
      careCr: num(pp.care_cr, 1), careSg: num(pp.care_sg, -0.2), careAp: num(pp.care_ap, 180),
      fdscr: num(pp.fdscr, 1.25), ficr: num(pp.ficr, 1.5),
      ndMat: num(pp.nd_mat, 0.01), divMat: num(pp.div_mat, 0.25),
      detGap: num(pp.det_gap, 2), ltmTol: num(pp.ltm_tol, 0.15), growthMax: num(pp.growth_max, 0.75),
      concW: num(pp.conc_w, 0.15), satThr: num(pp.sat_thr, 0.4),
      secLo: num(pp.sec_lo, 0.5), secHi: num(pp.sec_hi, 2),
      cagrSrc: str(pp.cagr_src, 'القوائم المالية'),
      docLink: bool(pp.doc_link, true),
      docLinkMode: extras.proformaExtras.docLinkMode,
      cashtol: num(pp.cashtol, 0.01), baltol: num(pp.baltol, 10),
    },
    agingTriggers: { ...extras.agingTriggers },
    stageCoeffs: { ...extras.stageCoeffs },
    indicatorGates: extras.indicatorGates,
  };

  cached = {
    referenceBase: { questions, options, indicators, documents, sectors: raw.sectors, stages: raw.stages },
    defaultPolicy,
    demo: {
      company: raw.demo.company,
      hist: raw.demo.financial.hist,
      forecast: raw.demo.financial.forecast,
      answers: raw.demo.answers,
      documentStates: raw.demo.documents,
    },
    improvements: impFile.improvements,
    pending: impFile.pending,
    raw, extras,
  };
  return cached;
}

/** نسخة مرجعية باسم جدول محدد («مواءمة السياسة» أو «الأصل») */
export function referenceWithVariant(variantName: string): ReferenceData {
  const base = loadAll();
  const raw = base.raw;
  const variant = variantName === 'policy_aligned' ? 'policy_aligned' : 'original';
  const mk = (rows: RawRow[]): ScoreTable => ({ variant, rows });
  const hist = variant === 'policy_aligned' ? mk(raw.demo.tables.hist_policy_aligned) : mk(raw.demo.tables.hist_original);
  const forecast = variant === 'policy_aligned' ? mk(raw.demo.tables.forecast_policy_aligned) : mk(raw.demo.tables.forecast_original);
  return { ...base.referenceBase, tables: { hist, forecast }, variantName, tableVariant: variant === 'policy_aligned' ? 'hist' : 'forecast' };
}

/** صفوف المرجع القطاعي الافتراضية (قيم أولية للاختبار — قابلة للتحرير) */
export function defaultSectorRefs(): SectorRefRow[] {
  const { extras, raw } = loadAll();
  const sr = extras.sectorReferenceDefaults;
  const sectorApplicable = ['CAGR', 'SalesGrowth', 'GPM', 'NPM', 'ROA', 'ROE', 'SGA', 'QR', 'NWC', 'AR', 'AP', 'INV', 'CCC', 'CFO'];
  const rows: SectorRefRow[] = [];
  for (const sector of raw.sectors) {
    if (sector === 'عام') continue;
    const sectorVals = sr.sectors[sector] ?? {};
    for (const key of sectorApplicable) {
      const market = sr.marketDefaults[key];
      if (market === undefined) continue;
      const sv = sectorVals[key] ?? market;
      rows.push({ sector, indicatorKey: key, sectorValue: sv, marketValue: market, note: sr.note });
    }
  }
  return rows;
}

/** حزمة السياسة الافتراضية (نسخة منقولة) للاستخدام المباشر */
export function defaultPolicy(): PolicyBundle {
  return structuredClone(loadAll().defaultPolicy);
}
