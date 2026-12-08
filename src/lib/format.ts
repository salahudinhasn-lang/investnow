/**
 * تنسيق موحّد للأرقام والتواريخ في التقارير.
 * قاعدة: أرقام لاتينية دائمًا (لا خلط بين ١٢٣ و123)، والتاريخ ميلادي أولًا ثم هجري.
 */

const nf = (digits = 0) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** رقم بفواصل الآلاف وأرقام لاتينية */
export function fmtNum(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return nf(digits).format(value);
}

/** مبلغ بالريال */
export function fmtSar(value: number | null | undefined, digits = 0): string {
  return value === null || value === undefined ? '—' : `${fmtNum(value, digits)} ر.س`;
}

/** تاريخ ميلادي ISO (YYYY-MM-DD) — لا لبس فيه */
export function fmtDate(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-CA'); // YYYY-MM-DD
}

/** تاريخ هجري (أم القرى) بأرقام لاتينية */
export function fmtHijri(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const y = get('year').replace(/\D/g, '');
    return `${y}-${get('month')}-${get('day')}`; // YYYY-MM-DD بلا لبس
  } catch {
    return '';
  }
}

/** "2026-12-07 م · 18/06/1448 هـ" */
export function fmtDateBoth(value: Date | string | number | null | undefined): string {
  const g = fmtDate(value);
  const h = fmtHijri(value);
  return h ? `${g} م · ${h} هـ` : g;
}
