import { AgingRow, AgingTriggerPolicy, Statement } from './types';
import { currentAssets, currentLiabilities } from './indicators';

/**
 * تقارير الأعمار المشروطة — القسم 7.1:
 * تُطلب عند محفّز واحد على الأقل: تجاوز الأيام حدًّا، أو جوهرية الرصيد إلى التمويل/النشاط،
 * أو تركّز أكبر طرف/صنف، أو اعتماد التمويل/السداد على البند، أو إشارة خطر.
 * الحدود من الإعدادات (أمثلة مقترحة). عدم الطلب ليس مستندًا ناقصًا؛
 * ومؤشرات الأيام لا تُحتسب «متحققة» إلا بإغلاق الطلب.
 */
export interface AgingTriggerOut {
  kind: 'مدينة' | 'دائنة' | 'مخزون';
  triggered: boolean;
  triggerReasons: string[];
  days: number | null;
  balance: number | null;
  closed: boolean;
}

export function evaluateAgingTriggers(
  stmts: Statement[],
  amount: number | null,
  topCustomer: number | null,
  topSupplier: number | null,
  agings: AgingRow[],
  policy: AgingTriggerPolicy,
  riskSignals: { ar?: boolean; ap?: boolean; inv?: boolean },
): AgingTriggerOut[] {
  const last = stmts[stmts.length - 1];
  const prev = stmts.length >= 2 ? stmts[stmts.length - 2] : null;
  const rev = last && last.rev ? last.rev : 0;
  const cogs = last && last.cogs ? last.cogs : 0;
  const avg = (a: number | null, b: number | null) => prev ? ((a ?? 0) + (b ?? 0)) / 2 : (a ?? 0);

  const arDays = prev && rev > 0 ? (avg(prev.ar, last?.ar ?? null) / rev) * 365 : null;
  const apDays = prev && cogs > 0 ? (avg(prev.ap, last?.ap ?? null) / cogs) * 365 : null;
  const invDays = prev && cogs > 0 ? (avg(prev.inv, last?.inv ?? null) / cogs) * 365 : null;
  const arBal = last?.ar ?? null, apBal = last?.ap ?? null, invBal = last?.inv ?? null;

  const out: AgingTriggerOut[] = [];
  const statuses = new Map(agings.map((a) => [a.kind, a]));

  const build = (
    kind: 'مدينة' | 'دائنة' | 'مخزون',
    days: number | null, limit: number, bal: number | null,
    balToFin: boolean, balToAct: boolean,
    conc: number | null, concLimit: number,
    relied: boolean, risk: boolean,
  ): AgingTriggerOut => {
    const reasons: string[] = [];
    if (days !== null && days > limit) reasons.push(`تجاوز الأيام الحد: ${(days).toFixed(1)} > ${limit} يومًا`);
    if (balToFin) reasons.push(`جوهرية الرصيد إلى التمويل: ${(bal ?? 0).toLocaleString('ar-SA')} ≥ ${policy.balToFin * 100}% من المبلغ`);
    if (balToAct) reasons.push(`جوهرية الرصيد إلى النشاط: ${(bal ?? 0).toLocaleString('ar-SA')} ≥ ${policy.balToAct * 100}% من الإيراد`);
    if (conc !== null && conc >= concLimit) reasons.push(`تركّز أكبر طرف: ${(conc * 100).toFixed(0)}% ≥ ${concLimit * 100}%`);
    if (relied) reasons.push('اعتماد التمويل/السداد على البند');
    if (risk) reasons.push('إشارة خطر على جودة الرصيد');
    const row = statuses.get(kind);
    return {
      kind,
      triggered: reasons.length > 0,
      triggerReasons: reasons,
      days,
      balance: bal,
      closed: row ? row.closed || row.status === 'مغلق' || row.status === 'معفى' : !reasons.length ? true : false,
    };
  };

  const n = (v: number | null) => (v === null ? 0 : v);
  out.push(build('مدينة', arDays, policy.arDays, arBal,
    amount !== null && n(arBal) >= policy.balToFin * amount,
    rev > 0 && n(arBal) >= policy.balToAct * rev,
    topCustomer, policy.concCust, riskSignals.ar ?? false, riskSignals.ar ?? false));
  out.push(build('دائنة', apDays, policy.apDays, apBal,
    amount !== null && n(apBal) >= policy.balToFin * amount,
    rev > 0 && n(apBal) >= policy.balToAct * rev,
    topSupplier, policy.concSupp, riskSignals.ap ?? false, riskSignals.ap ?? false));
  out.push(build('مخزون', invDays, policy.invDays, invBal,
    amount !== null && n(invBal) >= policy.balToFin * amount,
    rev > 0 && n(invBal) >= policy.balToAct * rev,
    null, policy.concInv, riskSignals.inv ?? false, riskSignals.inv ?? false));
  return out;
}
