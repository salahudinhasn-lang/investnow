import { Field, Statement } from './types';

/**
 * حساب المؤشرات المالية الـ19 لكل سنة — تعريفات القسم 5.1 حرفيًا.
 * قيم المقياس عند مقام غير موجود/غير موجب: الرافعة والدين/الملكية وتغطية الفوائد وخدمة الدين ⇒ 99،
 * والعائد على حقوق الملكية ⇒ −9.99 عند ملكية غير موجبة.
 */

export const HIST_KEYS = [
  'CAGR', 'SalesGrowth', 'GPM', 'NPM', 'ROA', 'ROE', 'SGA', 'CR', 'QR', 'NWC',
  'AR', 'AP', 'INV', 'CCC', 'CFO', 'LEV', 'GEAR', 'ICR', 'DSCR',
] as const;
export type IndicatorKey = typeof HIST_KEYS[number];

function n(v: Field, fallback = 0): number {
  return v === null || v === undefined || Number.isNaN(v) ? fallback : v;
}

export function netProfit(s: Statement): number {
  return n(s.rev) - n(s.cogs) - n(s.sga) - n(s.da) - n(s.other) - n(s.int) - n(s.tax);
}
export function ebitda(s: Statement): number {
  return n(s.rev) - n(s.cogs) - n(s.sga);
}
export function ebit(s: Statement): number {
  return ebitda(s) - n(s.da);
}
export function totalDebt(s: Statement): number {
  return n(s.std) + n(s.cltd) + n(s.ltd);
}
export function equity(s: Statement): number {
  return n(s.cap) + n(s.re);
}
export function currentAssets(s: Statement): number {
  return n(s.cash) + n(s.sti) + n(s.ar) + n(s.inv) + n(s.oca);
}
export function currentLiabilities(s: Statement): number {
  return n(s.ap) + n(s.std) + n(s.cltd) + n(s.ocl) + n(s.oncl);
}
export function totalAssets(s: Statement): number {
  return currentAssets(s) + n(s.nfa) + n(s.onca);
}
/** فرق الميزانية: الأصول − الخصوم − حقوق الملكية */
export function balanceDiff(s: Statement): number {
  const assets = currentAssets(s) + n(s.nfa) + n(s.onca);
  const liabEq = n(s.ap) + n(s.std) + n(s.cltd) + n(s.ocl) + n(s.ltd) + n(s.oncl) + n(s.cap) + n(s.re);
  return assets - liabEq;
}
/** مطابقة النقد: التغير المحسوب من التدفقات مقابل تغير رصيد النقد */
export function cashFlowImplied(s: Statement): number {
  return n(s.cfo) - n(s.capex) - n(s.prin) + n(s.newdebt) + n(s.neweq) - n(s.div);
}
/** صافي الربح المعلن من حركة حقوق الملكية (الاحتفظ به + التوزيعات) */
export function declaredProfit(curr: Statement, prev: Statement | null): number | null {
  if (!prev) return null;
  return (n(curr.re) - n(prev.re)) + n(curr.div);
}

export interface PerYear { year: number; value: number | null }

/**
 * قيم المؤشرات لسلسلة سنوات.
 * المؤشرات التدفقية (CAGR) تُحسب مرة واحدة للسلسلة، وأيام الدوران تُحسب لكل انتقال بين سنتين
 * (متوسط الرصيد ÷ تدفق السنة الأحدث × 365).
 */
export function computeIndicatorsPerYear(stmts: Statement[]): Record<string, PerYear[]> {
  const out: Record<string, PerYear[]> = {};
  const revs = stmts.map((s) => n(s.rev));
  const cagrs: PerYear[] = [];
  if (stmts.length >= 2 && revs[0] > 0 && revs[revs.length - 1] > 0) {
    const cagr = Math.pow(revs[revs.length - 1] / revs[0], 1 / (stmts.length - 1)) - 1;
    cagrs.push({ year: stmts[stmts.length - 1].year, value: cagr });
  }
  out['CAGR'] = cagrs;

  const sg: PerYear[] = [];
  for (let i = 1; i < stmts.length; i++) {
    if (revs[i - 1] > 0) sg.push({ year: stmts[i].year, value: revs[i] / revs[i - 1] - 1 });
  }
  out['SalesGrowth'] = sg;

  const gpm: PerYear[] = [], npm: PerYear[] = [], roa: PerYear[] = [], roe: PerYear[] = [];
  const sga: PerYear[] = [], cr: PerYear[] = [], qr: PerYear[] = [], nwc: PerYear[] = [];
  const cfo: PerYear[] = [], lev: PerYear[] = [], gear: PerYear[] = [], icr: PerYear[] = [], dscr: PerYear[] = [];
  for (const s of stmts) {
    const rev = n(s.rev), cl = currentLiabilities(s), ca = currentAssets(s);
    gpm.push({ year: s.year, value: rev > 0 ? (rev - n(s.cogs)) / rev : null });
    npm.push({ year: s.year, value: rev > 0 ? netProfit(s) / rev : null });
    roa.push({ year: s.year, value: totalAssets(s) > 0 ? netProfit(s) / totalAssets(s) : null });
    const eq = equity(s);
    roe.push({ year: s.year, value: eq > 0 ? netProfit(s) / eq : -9.99 });
    sga.push({ year: s.year, value: rev > 0 ? n(s.sga) / rev : null });
    cr.push({ year: s.year, value: cl > 0 ? ca / cl : null });
    qr.push({ year: s.year, value: cl > 0 ? (ca - n(s.inv)) / cl : null });
    nwc.push({ year: s.year, value: rev > 0 ? (ca - cl) / rev : null });
    cfo.push({ year: s.year, value: rev > 0 ? n(s.cfo) / rev : null });
    const e = ebitda(s);
    lev.push({ year: s.year, value: e > 0 ? totalDebt(s) / e : 99 });
    gear.push({ year: s.year, value: eq > 0 ? totalDebt(s) / eq : 99 });
    icr.push({ year: s.year, value: n(s.int) > 0 ? ebit(s) / n(s.int) : 99 });
    const svc = n(s.int) + n(s.prin);
    dscr.push({ year: s.year, value: svc > 0 ? e / svc : 99 });
  }
  Object.assign(out, { GPM: gpm, NPM: npm, ROA: roa, ROE: roe, SGA: sga, CR: cr, QR: qr, NWC: nwc, CFO: cfo, LEV: lev, GEAR: gear, ICR: icr, DSCR: dscr });

  // أيام الدوران لكل انتقال بين سنتين (متوسط الرصيد، المقام تدفق السنة الأحدث)
  const arD: PerYear[] = [], invD: PerYear[] = [], apD: PerYear[] = [], cccD: PerYear[] = [];
  for (let i = 1; i < stmts.length; i++) {
    const prev = stmts[i - 1], curr = stmts[i];
    const rev = n(curr.rev), cogs = n(curr.cogs);
    const avgAr = (n(prev.ar) + n(curr.ar)) / 2;
    const avgInv = (n(prev.inv) + n(curr.inv)) / 2;
    const avgAp = (n(prev.ap) + n(curr.ap)) / 2;
    const dso = rev > 0 ? (avgAr / rev) * 365 : null;
    const dio = cogs > 0 ? (avgInv / cogs) * 365 : null;
    const dpo = cogs > 0 ? (avgAp / cogs) * 365 : null;
    arD.push({ year: curr.year, value: dso });
    invD.push({ year: curr.year, value: dio });
    apD.push({ year: curr.year, value: dpo });
    cccD.push({ year: curr.year, value: dso !== null && dio !== null && dpo !== null ? dso + dio - dpo : null });
  }
  Object.assign(out, { AR: arD, INV: invD, AP: apD, CCC: cccD });
  return out;
}

/** قيم مؤشر التوقعات: متوسط مرجّح لسنوات التوقع (الأولى أعلى وزنًا) */
export function weightedForecastValue(values: PerYear[], weights: number[]): number | null {
  const vals = values.map((v) => v.value).filter((v): v is number => v !== null);
  if (vals.length === 0) return null;
  let sum = 0, wsum = 0;
  for (let i = 0; i < Math.min(vals.length, weights.length); i++) {
    sum += weights[i] * vals[i];
    wsum += weights[i];
  }
  // سنوات توقع أكثر من الأوزان المعرفة: توزيع متساوٍ للمتبقي
  if (vals.length > weights.length) {
    const rest = vals.length - weights.length;
    const w = (1 - weights.reduce((a, b) => a + b, 0)) / rest;
    for (let i = weights.length; i < vals.length; i++) { sum += w * vals[i]; wsum += w; }
  }
  return wsum > 0 ? sum / wsum : null;
}
