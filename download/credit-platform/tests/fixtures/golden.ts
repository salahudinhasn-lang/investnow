import {
  AnswerRow, ApplicationData, CompanyData, DocumentStatus, EngineInput, Statement,
} from '@/lib/engine/types';
import { defaultSectorRefs, loadAll, referenceWithVariant } from '@/lib/engine/defaults';
import { loadAll as _l } from '@/lib/engine/defaults';

/**
 * باني الحالة الذهبية من demo.reference_data.json — نفس مسار التحويل المستخدم
 * في طبقة الـAPI والواجهة (اختبار التكامل يعتمد عليه).
 */

const FIELDS = ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt'] as const;

function mapStatement(raw: Record<string, unknown>, year: number, label: string, sourceType: string): Statement {
  const s = { year, label, sourceType } as unknown as Statement;
  for (const f of FIELDS) {
    const v = raw[f];
    (s as unknown as Record<string, number | null>)[f] = typeof v === 'number' ? v : null;
  }
  return s;
}

export function buildGoldenInput(overrides?: {
  stageMethod?: string; stageManual?: string | null; nogoFlags?: Record<string, boolean>;
  sector?: string; amount?: number | null; forecastScale?: number; closeAgings?: boolean;
  answers?: Record<string, string>; pd?: number | null; equityNeg?: boolean; balanceShift?: number;
  q55Grade1?: boolean; missingAudited?: boolean; histGrowth2?: boolean;
}): EngineInput {
  const d = loadAll();
  const demo = d.demo;
  const ov = overrides ?? {};

  const company: CompanyData = {
    name: String(demo.company.name ?? ''),
    commercialRegister: String(demo.company.commercial_register ?? ''),
    sector: ov.sector ?? String(demo.company.sector ?? 'عام'),
    stageMethod: ov.stageMethod ?? String(demo.company.stage_manual ? 'يدوي' : 'آلي من النمو'),
    stageManual: (ov.stageManual !== undefined ? ov.stageManual : (demo.company.stage_manual as string | null)) as CompanyData['stageManual'],
    goingConcernDoubt: String(demo.company.going_concern_doubt ?? 'لا'),
    defaultProbability: ov.pd !== undefined ? ov.pd : (demo.company.default_probability as number | null),
    topCustomer: demo.company.top_customer as number | null,
    top3Customers: demo.company.top3_customers as number | null,
    topSupplier: demo.company.top_supplier as number | null,
    ltmRevenue: demo.company.ltm_revenue as number | null,
    ltmPrevRevenue: demo.company.ltm_prev_revenue as number | null,
  };

  const application: ApplicationData = {
    type: String(demo.company.request_type ?? 'تمويل دين'),
    amount: ov.amount !== undefined ? ov.amount : (demo.company.amount as number),
    tenorMonths: demo.company.tenor_months as number,
    uses: String(demo.company.uses ?? ''),
    collateralType: String(demo.company.collateral_type ?? ''),
    collateralValue: demo.company.collateral_value as number | null,
    financingInForecast: false,
    nogoFlags: ov.nogoFlags ?? {},
    pendingManualChecks: [],
  };

  const histLabels = Object.keys(demo.hist); // E, F, G
  const hist: Statement[] = histLabels.map((label, i) => {
    const raw = { ...demo.hist[label] };
    if (ov.histGrowth2 && i === histLabels.length - 1) {
      // سيناريو: نمو تاريخي 2% — آخر سنة = السابقة × 1.02
      const prev = demo.hist[histLabels[i - 1]];
      raw.rev = Math.round(Number(prev.rev) * 1.02);
    }
    if (ov.equityNeg && i === histLabels.length - 1) {
      // ملكية سالبة مع بقاء الميزانية متوازنة: خسائر متراكمة تُموَّل من الذمم الدائنة
      const origRe = Number(demo.hist[label].re as number);
      raw.re = -(Number(raw.cap) + 1);
      raw.ap = Number(raw.ap) + origRe - Number(raw.re);
    }
    if (ov.balanceShift && i === histLabels.length - 1) {
      raw.cash = Number(raw.cash) + ov.balanceShift;
    }
    return mapStatement(raw, Number(raw.year), label, String(raw.type));
  });

  const fcLabels = Object.keys(demo.forecast);
  const forecast: Statement[] = fcLabels.map((label) => {
    const raw = { ...demo.forecast[label] };
    if (ov.forecastScale && ov.forecastScale !== 1) {
      for (const f of ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax'] as const) {
        raw[f] = Number(raw[f]) * ov.forecastScale;
      }
      // إعادة بناء ميزانية متوازنة وتدفقات متسقة بعد التضخيم
      const base = demo.forecast[label];
      const ratio = (f: string) => Number(base[f] as number) / Number(base.rev as number);
      const rev = Number(raw.rev);
      raw.cash = rev * ratio('cash');
      raw.ar = rev * ratio('ar');
      raw.inv = rev * ratio('inv');
      raw.ap = rev * ratio('ap');
      raw.cfo = Number(raw.cfo) * ov.forecastScale;
      raw.re = Number(base.re as number) * ov.forecastScale; // الاحتفاظ بنسبة الملكية
      // توازن: assets = cash+sti+ar+inv+oca+nfa+onca vs L+E — نضبط re لتحقيق التوازن
      const assets = Number(raw.cash) + Number(raw.sti ?? 0) + Number(raw.ar) + Number(raw.inv) + Number(raw.oca ?? 0) + Number(raw.nfa) + Number(raw.onca ?? 0);
      const liab = Number(raw.ap) + Number(raw.std ?? 0) + Number(raw.cltd ?? 0) + Number(raw.ocl ?? 0) + Number(raw.ltd ?? 0) + Number(raw.oncl ?? 0);
      raw.re = assets - liab - Number(raw.cap);
    }
    return mapStatement(raw, Number(raw.year), label, String(raw.type));
  });

  const answers: AnswerRow[] = Object.entries(demo.answers).map(([qid, a]) => ({
    questionId: Number(qid),
    answer: ov.answers && ov.answers[qid] !== undefined ? ov.answers[qid] : a.answer,
    applicable: a.applicable === 'منطبق',
    verification: a.verification as AnswerRow['verification'],
    justification: null,
  }));
  // تبريرات إلزامية لبنود H/M دون الدرجة 5 (مدخلات الحالة الذهبية كاملة كما في تدفق المحلل)
  const justifications: Record<number, string> = {
    24: 'استخدام النقد منتظم وخطة الاستخدام موثقة مع خطط تدفق نقدي معتمدة',
    46: 'درجة الولاء مقاسة بمؤشرات احتفاظ دورية رغم غياب نظام متقدم',
  };
  for (const a of answers) {
    if (justifications[a.questionId]) a.justification = justifications[a.questionId];
  }
  if (ov.q55Grade1) {
    const q55 = answers.find((a) => a.questionId === 55);
    if (q55) q55.answer = 'تجاوزات متكررة أو تأخيرات أو استخدام غير مصرح به لخطوط الائتمان';
  }
  // الإجابات الم overriding تُرفق تبريرًا (البنود H/M دون الدرجة 5 تستلزم تبريرًا إلزاميًا)
  if (ov.answers) {
    for (const a of answers) {
      if (ov.answers[String(a.questionId)] !== undefined && !a.justification) {
        a.justification = 'مبرَّر موثق في مسار التحليل';
      }
    }
  }

  const documents: Record<string, DocumentStatus> = {};
  for (const doc of referenceWithVariant('policy_aligned').documents) {
    documents[doc.name] = (demo.documentStates[doc.name] ?? 'مستلم') as DocumentStatus;
  }
  if (ov.missingAudited) documents['القوائم المالية المدققة (3 سنوات)'] = 'مفقود';

  const agings = ['مدينة', 'دائنة', 'مخزون'].map((kind) => ({
    kind: kind as 'مدينة' | 'دائنة' | 'مخزون',
    requested: true,
    status: (ov.closeAgings === false ? 'مطلوب' : 'مغلق') as 'مطلوب' | 'مغلق',
    closed: ov.closeAgings === false ? false : true,
    qualityResult: 'سليم',
  }));

  return {
    company,
    application,
    hist,
    forecast,
    answers,
    documents,
    agings,
    policy: d.defaultPolicy,
    reference: referenceWithVariant('policy_aligned'),
    sectorRefs: defaultSectorRefs(),
  };
}
