import { PolicyBundle, ScoreTable, ScoreRow } from './types';

/**
 * جداول الدرجات — القسم 5.2:
 * درجة المؤشر = 1 + عدد نقاط الفصل (من 8) الأقل من القيمة (اتجاه ↑)
 * أو الأكبر/المساوية للقيمة (اتجاه ↓).
 * معامل القطاع يُطبَّق بضرب نقاط الفصل في المعامل (ما يعادل قسمة القيمة على المعامل).
 */

/** اسم صف الجدول لكل مفتاح مؤشر — مؤشرا النمو يشتركان في صف «نمو المبيعات»
 *  (الصف 19 فارغ في reference_data.json بكل النسخ). */
export const TABLE_ROW_BY_KEY: Record<string, string> = {
  CAGR: 'نمو المبيعات',
  SalesGrowth: 'نمو المبيعات',
  GPM: 'هامش الربح الإجمالي',
  NPM: 'هامش الربح الصافي',
  ROA: 'العائد على الأصول',
  ROE: 'العائد على حقوق الملكية',
  SGA: 'نسبة المصاريف ع. و إ. من المبيعات',
  CR: 'نسبة السيولة الحالية',
  QR: 'نسبة السيولة السريعة',
  NWC: 'صافي رأس المال العامل إلى الإيرادات',
  AR: 'أعمار الذمم المدينة (يوم)',
  AP: 'أعمار الذمم الدائنة (يوم)',
  INV: 'أعمار المخزون (يوم)',
  CCC: 'دورة التحويل النقدي (يوم)',
  CFO: 'التدفقات التشغيلية إلى الإيرادات',
  LEV: 'الرافعة المالية (دين/EBITDA)',
  GEAR: 'نسبة الدين التجاري لحقوق الملكية',
  ICR: 'تغطية الفوائد',
  DSCR: 'تغطية خدمة الدين',
};

export function tableRow(table: ScoreTable, key: string): ScoreRow | null {
  const name = TABLE_ROW_BY_KEY[key];
  return table.rows.find((r) => r.name === name && r.cuts.some((c) => c !== null)) ?? null;
}

export function gradeFromCuts(value: number, cuts: (number | null)[], direction: 1 | -1, sectorCoef = 1): number | null {
  const effective = cuts.filter((c): c is number => c !== null).map((c) => c * sectorCoef);
  if (effective.length === 0) return null;
  if (direction === 1) {
    return 1 + effective.filter((c) => c < value).length;
  }
  return 1 + effective.filter((c) => c >= value).length;
}

export function gradeForIndicator(
  table: ScoreTable, key: string, value: number, sectorCoef = 1,
): number | null {
  const row = tableRow(table, key);
  if (!row || row.direction === null) return null;
  return gradeFromCuts(value, row.cuts, row.direction, sectorCoef);
}

/** قراءة وضع الجداول من الإعدادات: «مواءمة السياسة» أو «الأصل» */
export function pickTable(
  tables: { hist: ScoreTable; forecast: ScoreTable },
  scope: 'hist' | 'forecast',
  variantName: string,
): ScoreTable {
  const t = tables[scope];
  return t.variant === variantName ? t : t.variant === 'policy_aligned' ? tables[scope] : t;
}

export function clampSectorCoef(coef: number, policy: PolicyBundle): number {
  return Math.min(policy.proforma.secHi, Math.max(policy.proforma.secLo, coef));
}
