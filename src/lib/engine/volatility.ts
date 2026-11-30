import { PolicyBundle } from './types';

/**
 * القيمة الأساس ومقياس التذبذب — القسم 6.1:
 * - القيمة الأساس: متوسط مرجّح (3+ سنوات: 50/30/20 الأحدث أولًا؛ سنتان: 60/40؛ سنة: 100%).
 * - مقياس التذبذب: انحراف المجتمع ÷ |المتوسط| لثلاث سنوات فأكثر (خيارات: عينة/خط الاتجاه/مدى نسبي)؛
 *   سنتان: |س2−س1| ÷ متوسط القيم المطلقة.
 * - خصم التذبذب بالشرائح مع حد أقصى حسب عدد السنوات.
 * - إعفاء المسار المتحسن (المعتمد): تحسن باتجاه واحد بحسب اتجاه المؤشر يلغي الخصم.
 */
export function baselineValue(values: number[], policy: PolicyBundle): number | null {
  const v = values;
  if (v.length === 0) return null;
  if (v.length >= 3) {
    const w = policy.volatility.weights3; // الأحدث أولًا
    return w[0] * v[v.length - 1] + w[1] * v[v.length - 2] + w[2] * v[v.length - 3];
  }
  if (v.length === 2) {
    const w = policy.volatility.weights2;
    return w[0] * v[1] + w[1] * v[0];
  }
  return v[0];
}

/** عدد السنوات الفعّالة (القيم غير الفارغة) */
export function effectiveYears(values: (number | null)[]): number {
  return values.filter((v) => v !== null).length;
}

export function volatilityMetric(values: number[], metric: string): number | null {
  const v = values;
  if (v.length < 2) return null;
  if (v.length === 2) {
    const avgAbs = (Math.abs(v[0]) + Math.abs(v[1])) / 2;
    if (avgAbs === 0) return Math.abs(v[1] - v[0]) === 0 ? 0 : null;
    return Math.abs(v[1] - v[0]) / avgAbs;
  }
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  if (mean === 0) return null;
  let sd: number;
  if (metric === 'انحراف العينة') {
    sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
  } else if (metric === 'المدى النسبي') {
    return (Math.max(...v) - Math.min(...v)) / Math.abs(mean);
  } else if (metric === 'حول خط الاتجاه') {
    // انحراف الفروض حول خط اتجاه خطي مقسومًا على |المتوسط|
    const n = v.length;
    const xm = (n - 1) / 2;
    const ym = mean;
    let sxy = 0, sxx = 0;
    for (let i = 0; i < n; i++) { sxy += (i - xm) * (v[i] - ym); sxx += (i - xm) ** 2; }
    const slope = sxx !== 0 ? sxy / sxx : 0;
    const intercept = ym - slope * xm;
    const resid = v.map((y, i) => y - (slope * i + intercept));
    sd = Math.sqrt(resid.reduce((a, b) => a + b ** 2, 0) / n);
  } else {
    // انحراف المجتمع (افتراضي)
    sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  }
  return sd / Math.abs(mean);
}

/** هل يتحسن المسار باتجاه واحد بحسب اتجاه المؤشر؟ (≥ مع تفضيل تغير فعلي) */
export function isImprovingPath(values: number[], direction: 1 | -1): boolean {
  if (values.length < 2) return false;
  let monotone = true;
  for (let i = 1; i < values.length; i++) {
    if (direction === 1 ? values[i] < values[i - 1] : values[i] > values[i - 1]) { monotone = false; break; }
  }
  if (!monotone) return false;
  return values[values.length - 1] !== values[0]; // ثبات تام ليس تحسنًا (وتذبذبه صفر على أي حال)
}

export function volatilityDiscount(
  cv: number | null, years: number, policy: PolicyBundle, direction: 1 | -1, values: number[],
): { discount: number; exempted: boolean } {
  const vp = policy.volatility;
  if (cv === null || years < 2) return { discount: 0, exempted: false };
  if (vp.improveExempt && isImprovingPath(values, direction)) return { discount: 0, exempted: true };
  const tiers = vp.tiers; // [0.15, 0.3, 0.6]
  let discount = vp.discount[0];
  if (cv > tiers[2]) discount = vp.discount[3];
  else if (cv > tiers[1]) discount = vp.discount[2];
  else if (cv > tiers[0]) discount = vp.discount[1];
  const cap = years >= 3 ? vp.cap3 : years === 2 ? vp.cap2 : vp.cap1;
  return { discount: Math.min(discount, cap), exempted: false };
}

/** خصم قصر التاريخ: 3+ سنوات 0، سنتان 1، سنة 2 (من الإعدادات shortHistory: [0,1,2]) */
export function shortHistoryDiscount(years: number, policy: PolicyBundle): number {
  const sh = policy.volatility.shortHistory;
  if (years >= 3) return sh[0];
  if (years === 2) return sh[1];
  return sh[2];
}
