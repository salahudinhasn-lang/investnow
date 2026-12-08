import {
  AnswerRow, ApplicationData, CompanyData, ForecastIndicatorScore, GateResult, HistIndicatorScore,
  PolicyBundle, QuestionDef, Reason, Statement,
} from './types';
import { equity, netProfit } from './indicators';

/**
 * بوابات القرار — القسم 8 حرفيًا.
 * كل بوابة: فئة، آلي/يدوي، مستقلة (تُعدّ) أو مشتقة (تُعرض ولا تُعدّ).
 * الفحص اليدوي غير المنجز يمنع القرار، ولا عدّ مزدوج للسبب نفسه (مفاتيح فريدة).
 */

export interface GatesContext {
  policy: PolicyBundle;
  company: CompanyData;
  application: ApplicationData;
  questions: QuestionDef[];
  gradeOf: Map<number, number | null>;       // درجة كل سؤال
  careOf: Map<number, number>;               // حد عناية السؤال
  stopOf: Map<number, number>;               // حد إيقاف السؤال
  histScores: HistIndicatorScore[];
  forecastScores: ForecastIndicatorScore[];
  hist: Statement[];
  forecast: Statement[];
  pfValues: { dscr: number | null; icr: number | null };
  deteriorated: string[];                    // مؤشرات H/M بتدهور حديث
  optimismGap: number | null;
}

const n = (v: number | null | undefined) => (v === null || v === undefined ? 0 : v);

/** 8.1 الرفض المباشر (No-Go) — يوقف المحرك مهما كانت الدرجة */
export function noGoGates(ctx: GatesContext): GateResult[] {
  const gates: GateResult[] = [];
  const manual: [string, string][] = [
    ['sanctions', 'تطابق مع قوائم العقوبات (محلية/دولية/الأمم المتحدة)'],
    ['kyc', 'تعذّر استكمال اعرف عميلك أو الإفصاح عن المستفيد الحقيقي'],
    ['fundsSource', 'مصدر أموال غير مشروع أو غير موثّق'],
    ['highRiskCountry', 'دولة عالية المخاطر (FATF) أو خاضعة لعقوبات شاملة'],
    ['pep', 'شخص سياسي ممثل للخطر دون مبرر اقتصادي'],
    ['illegalActivity', 'نشاط غير مشروع أو محظور'],
    ['unlicensedHighRisk', 'نشاط عالي المخاطر دون ترخيص (عملات مشفرة، نقدي مكثّف)'],
    ['negativeMedia', 'تغطية إعلامية سلبية أو احتيال موثق'],
  ];
  for (const [key, title] of manual) {
    gates.push({ key: `nogo_${key}`, category: 'NO_GO', title, origin: 'يدوي', kind: 'مستقلة', triggered: ctx.application.nogoFlags[key] === true });
  }
  const g58 = ctx.gradeOf.get(58);
  gates.push({ key: 'nogo_q58', category: 'NO_GO', title: 'أحكام تنفيذ أو قضايا جوهرية (بند 58 ≤ 2)', origin: 'آلي', kind: 'مستقلة', triggered: g58 != null && g58 <= 2, sourceId: 'س:58' });
  const g55 = ctx.gradeOf.get(55), g57 = ctx.gradeOf.get(57);
  gates.push({ key: 'nogo_q55_57', category: 'NO_GO', title: 'تعثّر سداد قائم (بند 55 أو 57 = 1)', origin: 'آلي', kind: 'مستقلة', triggered: g55 === 1 || g57 === 1, sourceId: 'س:55/57' });
  const g62 = ctx.gradeOf.get(62);
  gates.push({ key: 'nogo_q62', category: 'NO_GO', title: 'السجل التجاري منتهٍ أو تحت الإلغاء (بند 62 ≤ 2)', origin: 'آلي', kind: 'مستقلة', triggered: g62 != null && g62 <= 2, sourceId: 'س:62' });
  return gates;
}

/** 8.2 الإيقاف النهائي — سقف الدرجة 4.49 والرفض */
export function haltGates(ctx: GatesContext): GateResult[] {
  const gates: GateResult[] = [];
  const ig = ctx.policy.indicatorGates;
  const last = ctx.hist[ctx.hist.length - 1];

  if (last) {
    gates.push({ key: 'halt_equity', category: 'HALT', title: 'حقوق ملكية ≤ 0 في آخر سنة تاريخية', origin: 'آلي', kind: 'مستقلة', triggered: equity(last) <= 0, sourceId: 'م:EQ' });
  }

  // بنود نوعية بإجابة في عمود الإيقاف (من بيانات المصفوفة) + بند 49 «لا»
  for (const q of ctx.questions) {
    const stop = ctx.stopOf.get(q.id) ?? 0;
    const g = ctx.gradeOf.get(q.id);
    if (stop > 0 && g != null && g <= stop) {
      gates.push({ key: `halt_q${q.id}`, category: 'HALT', title: `إجابة بند ${q.id} في عمود الإيقاف (الدرجة ${g} ≤ ${stop})`, origin: 'آلي', kind: 'مستقلة', triggered: true, sourceId: `س:${q.id}` });
    }
  }
  const g49 = ctx.gradeOf.get(49);
  gates.push({ key: 'halt_q49', category: 'HALT', title: 'لم يُؤسَّس كيان قانوني (بند 49 = «لا»)', origin: 'آلي', kind: 'مستقلة', triggered: g49 === 1, sourceId: 'س:49' });

  const dscr = ctx.histScores.find((s) => s.key === 'DSCR');
  const icr = ctx.histScores.find((s) => s.key === 'ICR');
  const lev = ctx.histScores.find((s) => s.key === 'LEV');
  const gear = ctx.histScores.find((s) => s.key === 'GEAR');
  const stopDscr = ig['DSCR']?.stop?.value;
  gates.push({ key: 'halt_dscr', category: 'HALT', title: `تغطية خدمة الدين < ${stopDscr}x (إيقاف)`, origin: 'آلي', kind: 'مستقلة', triggered: stopDscr !== undefined && dscr?.baseline != null && dscr.baseline < stopDscr, sourceId: 'م:DSCR' });
  const stopIcr = ig['ICR']?.stop?.value;
  gates.push({ key: 'halt_icr', category: 'HALT', title: `تغطية الفوائد < ${stopIcr}x (إيقاف)`, origin: 'آلي', kind: 'مستقلة', triggered: stopIcr !== undefined && icr?.baseline != null && icr.baseline < stopIcr, sourceId: 'م:ICR' });
  const stopLev = ig['LEV']?.stop?.grade;
  gates.push({ key: 'halt_lev', category: 'HALT', title: `الرافعة المالية في درجة الإيقاف (≤ ${stopLev})`, origin: 'آلي', kind: 'مستقلة', triggered: stopLev !== undefined && lev?.finalGrade != null && lev.finalGrade <= stopLev, sourceId: 'م:LEV' });
  const stopGear = ig['GEAR']?.stop?.grade;
  gates.push({ key: 'halt_gear', category: 'HALT', title: `الدين/الملكية في درجة الإيقاف (≤ ${stopGear})`, origin: 'آلي', kind: 'مستقلة', triggered: stopGear !== undefined && gear?.finalGrade != null && gear.finalGrade <= stopGear, sourceId: 'م:GEAR' });

  // قاعدة التدفق التشغيلي السالب (قرار معلّق أ/ب من الإعدادات)
  if (last) {
    const cfoLast = n(last.cfo);
    const cfoPrev = ctx.hist.length >= 2 ? n(ctx.hist[ctx.hist.length - 2].cfo) : null;
    if (ctx.policy.gates.cfoRule === 'ب') {
      gates.push({ key: 'halt_cfo', category: 'HALT', title: 'تدفق تشغيلي سالب (قاعدة ب: إيقاف من أول سنة)', origin: 'آلي', kind: 'مستقلة', triggered: cfoLast < 0, sourceId: 'م:CFO' });
    } else {
      gates.push({ key: 'halt_cfo', category: 'HALT', title: 'تدفق تشغيلي سالب لآخر سنتين (قاعدة أ: إيقاف)', origin: 'آلي', kind: 'مستقلة', triggered: cfoLast < 0 && cfoPrev !== null && cfoPrev < 0, sourceId: 'م:CFO' });
    }
  }

  // ما بعد التمويل: DSCR/ICR دون حد الإيقاف
  const pfDscr = ctx.pfValues.dscr;
  gates.push({ key: 'halt_pf_dscr', category: 'HALT', title: 'DSCR بعد التمويل دون حد الإيقاف', origin: 'آلي', kind: 'مشتقة', triggered: pfDscr !== null && stopDscr !== undefined && pfDscr < stopDscr, sourceId: 'م:DSCR-proforma' });
  const pfIcr = ctx.pfValues.icr;
  gates.push({ key: 'halt_pf_icr', category: 'HALT', title: 'تغطية الفوائد بعد التمويل دون حد الإيقاف', origin: 'آلي', kind: 'مشتقة', triggered: pfIcr !== null && stopIcr !== undefined && pfIcr < stopIcr, sourceId: 'م:ICR-proforma' });
  return gates;
}

/**
 * 8.3 العناية الإضافية: تحليل أعمق / لجنة الائتمان / قبول مشروط.
 * مفاتيح فريدة لمنع العد المزدوج؛ المشتقة تُعرض ولا تُعدّ.
 */
export function careGates(ctx: GatesContext): { gates: GateResult[]; reasons: Reason[] } {
  const gates: GateResult[] = [];
  const reasons: Reason[] = [];
  const p = ctx.policy;
  const ig = p.indicatorGates;
  const add = (
    key: string, category: GateResult['category'], title: string, detail: string,
    source: Reason['source'], sourceId: string, itemNo: string | undefined, triggered: boolean,
  ) => {
    gates.push({ key, category, title, origin: 'آلي', kind: 'مستقلة', triggered, sourceId });
    if (triggered) {
      reasons.push({
        key, title, detail,
        impact: category === 'COMMITTEE' ? 600 : category === 'DEEPER' ? 500 : 450,
        source, sourceId, itemNo,
        action: category === 'COMMITTEE' ? 'مراجعة لجنة الائتمان' : category === 'DEEPER' ? 'تحليل أعمق مطلوب' : 'قبول مشروط',
        level: category === 'COMMITTEE' ? 6 : category === 'DEEPER' ? 7 : 8,
      });
    }
  };

  // ===== تحليل أعمق =====
  const q20g = ctx.gradeOf.get(20), q20Care = ctx.careOf.get(20) ?? 0;
  add('deep_customer', 'DEEPER', 'تركّز العملاء', `أكبر عميل ${(n(ctx.company.topCustomer) * 100).toFixed(0)}% — أكبر 3: ${(n(ctx.company.top3Customers) * 100).toFixed(0)}%`, 'سؤال', 'س:20', '20',
    (ctx.company.topCustomer != null && ctx.company.topCustomer > 0.8) || (ctx.company.top3Customers != null && ctx.company.top3Customers > 0.9) || (q20Care > 0 && q20g != null && q20g <= q20Care));
  add('deep_supplier', 'DEEPER', 'تركّز الموردين', `أكبر مورد ${(n(ctx.company.topSupplier) * 100).toFixed(0)}%`, 'سؤال', 'س:21', '21', ctx.company.topSupplier != null && ctx.company.topSupplier > 0.8);
  add('deep_recency', 'DEEPER', 'حداثة الإيرادات', `سنوات التاريخ المالي ${ctx.hist.length} (< 2)`, 'فحص', 'ف:التاريخ', undefined, ctx.hist.length < 2);
  const q6g = ctx.gradeOf.get(6), q6Care = ctx.careOf.get(6) ?? 0;
  add('deep_finorg', 'DEEPER', 'ضعف التنظيم المالي', 'بند 6 (الفهم المحاسبي والمالي) في حالة عناية', 'سؤال', 'س:6', '6', q6Care > 0 && q6g != null && q6g <= q6Care);
  const q24g = ctx.gradeOf.get(24), q24Care = ctx.careOf.get(24) ?? 0;
  add('deep_funding', 'DEEPER', 'الاعتماد على جولة تمويل مستقبلية', 'بند 24 (استخدام النقد) في حالة عناية', 'سؤال', 'س:24', '24', q24Care > 0 && q24g != null && q24g <= q24Care);
  const q61g = ctx.gradeOf.get(61), q61Care = ctx.careOf.get(61) ?? 0;
  add('deep_reg', 'DEEPER', 'حساسية تنظيمية/شرعية', 'بند 61 (التراخيص) في حالة عناية', 'سؤال', 'س:61', '61', q61Care > 0 && q61g != null && q61g <= q61Care);
  const gap = ctx.optimismGap;
  add('deep_gap', 'DEEPER', 'توقعات تتجاوز التاريخ', `فجوة التفاؤل ${gap === null ? '—' : (gap * 100).toFixed(1) + '%'} > ${(p.forecast.gapCare * 100).toFixed(0)}%`, 'مؤشر', 'م:الفجوة', undefined, gap !== null && gap > p.forecast.gapCare);
  const lastRev = ctx.hist.length ? n(ctx.hist[ctx.hist.length - 1].rev) : 0;
  let newDebtSum = ctx.forecast.reduce((a, s) => a + n(s.newdebt), 0);
  if (ctx.application.financingInForecast) newDebtSum = Math.max(0, newDebtSum - n(ctx.application.amount));
  add('deep_borrow', 'DEEPER', 'اقتراض جديد جوهري', `إجمالي الاقتراض الجديد ${newDebtSum.toLocaleString('en-US')} > ${(p.proforma.ndMat * 100).toFixed(0)}% من إيراد آخر سنة`, 'مؤشر', 'م:newdebt', undefined, lastRev > 0 && newDebtSum > p.proforma.ndMat * lastRev);
  const divSum = ctx.hist.reduce((a, s) => a + n(s.div), 0) + ctx.forecast.reduce((a, s) => a + n(s.div), 0);
  const fcNpSum = ctx.forecast.reduce((a, s) => a + netProfit(s), 0);
  add('deep_div', 'DEEPER', 'توزيعات جوهرية', `التوزيعات ${divSum.toLocaleString('en-US')} > ${(p.proforma.divMat * 100).toFixed(0)}% من صافي ربح التوقعات (${fcNpSum.toLocaleString('en-US')})`, 'مؤشر', 'م:div', undefined, fcNpSum > 0 && divSum > p.proforma.divMat * fcNpSum);
  for (const key of ctx.deteriorated) {
    add(`deep_deter_${key}`, 'DEEPER', `تدهور حديث في مؤشر H/M (${key})`, 'آخر سنة أضعف من ما قبلها بدرجتين أو أكثر', 'مؤشر', `م:${key}`, undefined, true);
  }
  const careDscr = ig['DSCR']?.care?.value;
  const stopDscr = ig['DSCR']?.stop?.value;
  gates.push({ key: 'deep_pf_dscr', category: 'DEEPER', title: 'DSCR بعد التمويل بين حدّي الإيقاف والعناية', origin: 'آلي', kind: 'مستقلة', triggered: pfValuesBetween(ctx, stopDscr, careDscr), sourceId: 'م:DSCR-proforma' });
  if (pfValuesBetween(ctx, stopDscr, careDscr)) {
    reasons.push({ key: 'deep_pf_dscr', title: 'DSCR بعد التمويل بين حدّي الإيقاف والعناية', detail: `DSCR بعد التمويل ${ctx.pfValues.dscr?.toFixed(2)}`, impact: 500, source: 'مؤشر', sourceId: 'م:DSCR-proforma', action: 'تحليل أعمق مطلوب', level: 7 });
  }

  // ===== لجنة الائتمان =====
  for (const q of ctx.questions) {
    if (q.section !== 'الإدارة' || q.weight <= 0) continue;
    const g = ctx.gradeOf.get(q.id);
    if (g === 1 && (ctx.careOf.get(q.id) ?? 0) === 0) {
      add(`comm_mgt_${q.id}`, 'COMMITTEE', `ضعف الإدارة الجوهري (بند ${q.id} = 1 بلا عمود عناية)`, q.question, 'سؤال', `س:${q.id}`, String(q.id), true);
    }
  }
  const q5g = ctx.gradeOf.get(5), q5Care = ctx.careOf.get(5) ?? 0;
  add('care_q5', 'COMMITTEE', 'الاعتماد على فرد', 'بند 5 في حالة عناية', 'سؤال', 'س:5', '5', q5Care > 0 && q5g != null && q5g <= q5Care);
  const weak = p.gates.weakGrade;
  for (const [qid, title] of [[23, 'حساسية العوامل الخارجية'], [22, 'غياب التأمين على العمليات'], [47, 'غياب العقود الملزمة مع الشركاء']] as const) {
    const g = ctx.gradeOf.get(qid);
    add(`care_q${qid}`, 'COMMITTEE', title, `بند ${qid} بدرجة ≤ ${weak}`, 'سؤال', `س:${qid}`, String(qid), g != null && g <= weak);
  }
  for (const qid of [53, 54, 55, 56, 57]) {
    const g = ctx.gradeOf.get(qid), care = ctx.careOf.get(qid) ?? 0;
    if (care > 0 && g != null && g <= care) {
      add(`care_q${qid}`, 'COMMITTEE', `ضعف السجل الائتماني (بند ${qid} ≤ ${care})`, '', 'سؤال', `س:${qid}`, String(qid), true);
    }
  }
  const lastFc = ctx.forecast[ctx.forecast.length - 1];
  add('comm_fc_cash', 'COMMITTEE', 'نقد متوقع سالب', 'رصيد النقد في آخر سنة توقع سالب', 'مؤشر', 'م:cash-fc', undefined, !!lastFc && n(lastFc.cash) < 0);
  const cr = ctx.histScores.find((s) => s.key === 'CR');
  add('comm_cr', 'COMMITTEE', 'السيولة الحالية أقل من 1', '', 'مؤشر', 'م:CR', undefined, cr?.baseline != null && cr.baseline < 1);
  gates.push({ key: 'comm_dscr', category: 'COMMITTEE', title: 'تغطية خدمة الدين أقل من حد الإيقاف', origin: 'آلي', kind: 'مشتقة', triggered: stopDscr !== undefined && dscrCheck(ctx, stopDscr), sourceId: 'م:DSCR' });
  if (ctx.hist.length >= 2) {
    const l1 = ctx.hist[ctx.hist.length - 1], l2 = ctx.hist[ctx.hist.length - 2];
    const lossLast = netProfit(l1) < 0, lossPrev = netProfit(l2) < 0;
    add('comm_loss_rev', 'COMMITTEE', 'خسارة مع تراجع الإيراد', '', 'مؤشر', 'م:NP', undefined, lossLast && n(l1.rev) < n(l2.rev));
    add('comm_loss_2y', 'COMMITTEE', 'خسارة سنتين متتاليتين', '', 'مؤشر', 'م:NP', undefined, lossLast && lossPrev);
  }
  add('comm_concern', 'COMMITTEE', 'شك في الاستمرارية', 'إشارة الشك في الاستمرارية في بيانات الشركة', 'سؤال', 'ش:الاستمرارية', undefined, ctx.company.goingConcernDoubt === 'نعم');
  add('comm_pd', 'COMMITTEE', `احتمالية التعثر ${ctx.company.defaultProbability === null ? '—' : (ctx.company.defaultProbability * 100).toFixed(0) + '%'} > ${(p.gates.pdCommittee * 100).toFixed(0)}%`, 'بوابة احتمالية التعثر', 'بوابة', 'ب:PD', undefined, ctx.company.defaultProbability != null && ctx.company.defaultProbability > p.gates.pdCommittee);
  if (ctx.policy.gates.cfoRule === 'أ' && ctx.hist.length >= 1) {
    const cfoLast = n(ctx.hist[ctx.hist.length - 1].cfo);
    const cfoPrev = ctx.hist.length >= 2 ? n(ctx.hist[ctx.hist.length - 2].cfo) : null;
    add('comm_cfo_1y', 'COMMITTEE', 'تدفق تشغيلي سالب (سنة — قاعدة أ: عناية)', '', 'مؤشر', 'م:CFO', undefined, cfoLast < 0 && !(cfoPrev !== null && cfoPrev < 0));
  }
  for (const [key, label] of [['LEV', 'الرافعة المالية'], ['GEAR', 'الدين/الملكية']] as const) {
    const s = ctx.histScores.find((x) => x.key === key);
    const careGrade = ig[key]?.care?.grade;
    if (s && careGrade !== undefined && s.finalGrade != null && s.finalGrade <= careGrade) {
      add(`comm_${key}`, 'COMMITTEE', `${label} بحالة عناية (درجة ≤ ${careGrade})`, '', 'مؤشر', `م:${key}`, undefined, true);
    }
  }
  const minDscrFc = minForecastDscr(ctx);
  add('comm_fdscr', 'COMMITTEE', `DSCR متوقع أدنى ${minDscrFc === null ? '—' : minDscrFc.toFixed(2)} < ${p.proforma.fdscr}`, '', 'مؤشر', 'م:DSCR-fc', undefined, minDscrFc !== null && minDscrFc < p.proforma.fdscr);
  const minIcrFc = minForecastIcr(ctx);
  add('comm_ficr', 'COMMITTEE', `ICR متوقع أدنى ${minIcrFc === null ? '—' : minIcrFc.toFixed(2)} < ${p.proforma.ficr}`, '', 'مؤشر', 'م:ICR-fc', undefined, minIcrFc !== null && minIcrFc < p.proforma.ficr);
  const negEqYear = ctx.forecast.find((s) => s.cap !== null && s.re !== null && equity(s) <= 0);
  add('comm_neg_eq_fc', 'COMMITTEE', 'ملكية متوقعة سالبة', negEqYear ? `سنة ${negEqYear.year}` : '', 'مؤشر', 'م:EQ-fc', undefined, !!negEqYear);
  const g59 = ctx.gradeOf.get(59);
  gates.push({ key: 'comm_redzone', category: 'COMMITTEE', title: 'نطاقات حمراء', origin: 'آلي', kind: 'مشتقة', triggered: g59 === 1, sourceId: 'س:59' });
  gates.push({ key: 'comm_pf_dscr', category: 'COMMITTEE', title: 'DSCR بعد التمويل دون حد العناية', origin: 'آلي', kind: 'مشتقة', triggered: ctx.pfValues.dscr !== null && careDscr !== undefined && ctx.pfValues.dscr < careDscr, sourceId: 'م:DSCR-proforma' });

  // ===== قبول مشروط =====
  for (const qid of [60, 61, 63, 64]) {
    const g = ctx.gradeOf.get(qid), care = ctx.careOf.get(qid) ?? 0, stop = ctx.stopOf.get(qid) ?? 0;
    if (care > 0 && g != null && g <= care && g > stop) {
      add(`cond_q${qid}`, 'CONDITIONAL', `ملاحظة قابلة للمعالجة بشرط سابق للتنفيذ (بند ${qid})`, '', 'سؤال', `س:${qid}`, String(qid), true);
    }
  }

  return { gates, reasons };
}

function pfValuesBetween(ctx: GatesContext, stop: number | undefined, care: number | undefined): boolean {
  const v = ctx.pfValues.dscr;
  return v !== null && stop !== undefined && care !== undefined && v >= stop && v < care;
}
function dscrCheck(ctx: GatesContext, stop: number): boolean {
  const d = ctx.histScores.find((s) => s.key === 'DSCR');
  return d?.baseline != null && d.baseline < stop;
}

function minForecastDscr(ctx: GatesContext): number | null {
  const vals = ctx.forecast.map((s) => {
    const e = n(s.rev) - n(s.cogs) - n(s.sga);
    const svc = n(s.int) + n(s.prin);
    return svc > 0 ? e / svc : null;
  }).filter((v): v is number => v !== null);
  return vals.length ? Math.min(...vals) : null;
}
function minForecastIcr(ctx: GatesContext): number | null {
  const vals = ctx.forecast.map((s) => {
    const e = n(s.rev) - n(s.cogs) - n(s.sga) - n(s.da);
    return n(s.int) > 0 ? e / n(s.int) : null;
  }).filter((v): v is number => v !== null);
  return vals.length ? Math.min(...vals) : null;
}

/** حالة عناية المؤشر المالي من الدرجة الخام — القسم 6.1 + جدول 8.4 (بيانات الإعدادات) */
export function indicatorCareStatus(
  key: string, rawGrade: number | null, baseline: number | null, weight: number, policy: PolicyBundle,
): { status: string | null; escalatesToCommittee: boolean } {
  const ig = policy.indicatorGates[key];
  if (!ig || rawGrade === null) return { status: null, escalatesToCommittee: false };
  const rule = ig.care;
  let triggered = false;
  if (rule) {
    if ((rule.type === 'value' || rule.type === 'value_and_grade' || rule.type === 'value_or_grade') && rule.value !== undefined && baseline !== null) {
      triggered = rule.gt ? baseline > rule.value : baseline < rule.value;
    }
    if (!triggered && (rule.type === 'grade' || rule.type === 'value_and_grade' || rule.type === 'value_or_grade') && rule.grade !== undefined) {
      triggered = rawGrade <= rule.grade;
    }
  }
  if (!triggered) return { status: null, escalatesToCommittee: false };
  return { status: 'عناية', escalatesToCommittee: weight >= policy.gates.careWeight };
}
