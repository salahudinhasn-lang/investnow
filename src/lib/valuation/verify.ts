import type { ValuationResult } from './types';

export interface VerificationItem {
  key: string;
  label: string;
  labelEn: string;
  hint: string;
  hintEn: string;
  required: boolean;
  category: 'مالي' | 'عملاء' | 'قانوني' | 'فريق' | 'تقني';
  categoryEn: 'Financial' | 'Customers' | 'Legal' | 'Team' | 'Technology';
}

export interface ExtraQuestion {
  key: string;
  q: string;
  qEn: string;
}

export interface VerificationState {
  items: Record<string, { verified?: boolean; rejected?: boolean; docId?: string; docName?: string; at?: string; note?: string }>;
  extras: Record<string, string>;
}

export interface DecisionOut {
  level: 'قبول مبدئي' | 'قبول مبدئي مشروط' | 'قبول نهائي' | 'قبول بشروط' | 'مرفوض';
  levelEn: 'Preliminary' | 'Preliminary (conditional)' | 'Final approval' | 'Conditional approval' | 'Rejected';
  reasons: string[];
  reasonsEn: string[];
  ready: boolean;
}

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const has = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);

/** قائمة المستندات المطلوبة لتحقق كل رقم أو إجابة جوهرية */
export function buildChecklist(answers: Record<string, unknown>): VerificationItem[] {
  const items: VerificationItem[] = [];
  const push = (i: VerificationItem) => items.push(i);
  if (n(answers.revenue_ttm) > 0) {
    push({ key: 'financial_statements', label: 'القوائم المالية آخر سنة (ميزانية + قائمة دخل)', labelEn: 'Latest financial statements', hint: 'أصول = خصوم + حقوق ملكية، موقعة أو مختومة.', hintEn: 'Assets = liabilities + equity, signed or stamped.', required: true, category: 'مالي', categoryEn: 'Financial' });
    push({ key: 'revenue_evidence', label: 'إثبات الإيراد (فواتير أو عقود أو كشف بنكي)', labelEn: 'Revenue evidence (invoices/contracts/bank statement)', hint: 'يطابق رقم الإيراد السنوي المدخل.', hintEn: 'Must match the annual revenue entered.', required: true, category: 'مالي', categoryEn: 'Financial' });
  }
  if (n(answers.active_customers) > 0) {
    push({ key: 'customers_evidence', label: 'قائمة العملاء وعقودهم', labelEn: 'Customer list and contracts', hint: 'أو تقرير نظام الفوترة (CRM).', hintEn: 'Or a CRM/billing system report.', required: true, category: 'عملاء', categoryEn: 'Customers' });
  }
  push({ key: 'cap_table', label: 'جدول الملكية والأسهم (Cap Table)', labelEn: 'Cap table', hint: 'المؤسسون، المستثمرون، ESOP.', hintEn: 'Founders, investors, ESOP.', required: true, category: 'قانوني', categoryEn: 'Legal' });
  if (has(answers.tech_ownership) && answers.tech_ownership !== 'none') {
    push({ key: 'ip_evidence', label: 'إثبات ملكية التقنية/الملكية الفكرية', labelEn: 'IP / technology ownership evidence', hint: 'تسجيل، عقد تطوير، أو ترخيص.', hintEn: 'Registration, development contract or licence.', required: true, category: 'تقني', categoryEn: 'Technology' });
  }
  if (Array.isArray(answers.regulatory_licenses) && answers.regulatory_licenses.filter((x) => x !== 'none').length) {
    push({ key: 'licenses', label: 'التراخيص التنظيمية السارية', labelEn: 'Valid regulatory licenses', hint: 'سارية وليست منتهية.', hintEn: 'Valid, not expired.', required: true, category: 'قانوني', categoryEn: 'Legal' });
  }
  push({ key: 'team_cv', label: 'سير المؤسسين والفريق التنفيذي', labelEn: 'Founder/executive CVs', hint: 'تثبت سنوات الخبرة المعلنة.', hintEn: 'Must support the experience claimed.', required: true, category: 'فريق', categoryEn: 'Team' });
  if (answers.social_proof === 'contracts' || (Array.isArray(answers.partnerships) && answers.partnerships.length)) {
    push({ key: 'contracts', label: 'العقود أو اتفاقيات الشراكة', labelEn: 'Contracts / partnership agreements', hint: 'المذكورة في الإجابات.', hintEn: 'As referenced in the answers.', required: true, category: 'قانوني', categoryEn: 'Legal' });
  }
  return items;
}

/** أسئلة إضافية تُولَّد من تناقضات أو أرقام تحتاج تفسيرًا قبل القرار النهائي */
export function buildExtras(answers: Record<string, unknown>): ExtraQuestion[] {
  const qs: ExtraQuestion[] = [];
  const add = (key: string, q: string, qEn: string) => qs.push({ key, q, qEn });
  if (n(answers.revenue_ttm) > 0 && n(answers.revenue_growth_hist) > 100) add('growth_basis', 'نمو الإيراد تجاوز 100% — ما أساسه (عقود جديدة، استحواذ، تغيير تسعير)؟', 'Revenue growth above 100% — what drives it?');
  if (n(answers.top3_concentration) >= 50) add('concentration_plan', 'تركّز العملاء مرتفع — ما خطة التنويع ومدة العقود؟', 'High customer concentration — what is the diversification plan?');
  if (n(answers.gross_margin) > 90) add('margin_basis', 'هامش الربح الإجمالي يتجاوز 90% — هل التكلفة المباشرة تشمل كل تكاليف التقديم؟', 'Gross margin above 90% — does COGS include all delivery costs?');
  if (n(answers.churn) === 0 && n(answers.active_customers) > 0) add('churn_zero', 'معدل الفقدان صفر — كيف يُقاس وما نافذة القياس؟', 'Zero churn — how is it measured and over what period?');
  if (n(answers.cash_balance) > Math.max(1, n(answers.revenue_ttm)) * 2) add('cash_source', 'النقد أكبر من مرتين الإيراد — ما مصدره؟', 'Cash is more than 2x revenue — what is the source?');
  if (!has(answers.prior_startup) || answers.prior_startup === 'none') add('team_evidence', 'لا تجربة تأسيس سابقة — ما الدليل على قدرة الفريق على التنفيذ؟', 'No prior startup — what proves execution capability?');
  return qs.slice(0, 6);
}

/** القرار: مبدئي قبل التحقق، ونهائي فقط بعد إثبات كل بند مطلوب والإجابة عن الأسئلة الإضافية */
export function computeDecision(
  answers: Record<string, unknown>,
  result: ValuationResult,
  state: VerificationState,
): DecisionOut {
  const items = buildChecklist(answers);
  const extras = buildExtras(answers);
  const verified = items.filter((i) => state.items[i.key]?.verified).length;
  const rejected = items.filter((i) => state.items[i.key]?.rejected);
  const missing = items.filter((i) => i.required && !state.items[i.key]?.verified);
  const unanswered = extras.filter((e) => !state.extras[e.key]?.trim());

  if (rejected.length) {
    return {
      level: 'مرفوض', levelEn: 'Rejected', ready: true,
      reasons: [`مستند غير مثبت أو مرفوض: ${rejected.map((r) => r.label).join('، ')}`],
      reasonsEn: [`Rejected or unverifiable document: ${rejected.map((r) => r.labelEn).join(', ')}`],
    };
  }
  if (missing.length || unanswered.length) {
    const reasons: string[] = [];
    const reasonsEn: string[] = [];
    if (missing.length) {
      reasons.push(`بانتظار ${missing.length} مستندًا: ${missing.slice(0, 3).map((m) => m.label).join('، ')}${missing.length > 3 ? '…' : ''}`);
      reasonsEn.push(`${missing.length} document(s) pending`);
    }
    if (unanswered.length) {
      reasons.push(`${unanswered.length} سؤال إضافي بلا إجابة`);
      reasonsEn.push(`${unanswered.length} follow-up question(s) unanswered`);
    }
    const conditional = verified > 0 || unanswered.length > 0 || (result.investorStakePct ?? 0) > 0.6;
    return {
      level: conditional ? 'قبول مبدئي مشروط' : 'قبول مبدئي',
      levelEn: conditional ? 'Preliminary (conditional)' : 'Preliminary',
      ready: false, reasons, reasonsEn,
    };
  }
  if ((result.investorStakePct ?? 0) > 0.7) {
    return {
      level: 'قبول بشروط', levelEn: 'Conditional approval', ready: true,
      reasons: ['التحقق مكتمل، لكن مبلغ الجولة يمنح المستثمر أكثر من 70% — يُشترط تخفيض المبلغ أو رفع القيمة'],
      reasonsEn: ['Verified, but the round gives the investor >70% — reduce the raise or raise the valuation'],
    };
  }
  return {
    level: 'قبول نهائي', levelEn: 'Final approval', ready: true,
    reasons: ['اكتمل التحقق من كل المستندات المطلوبة وأُجيب عن الأسئلة الإضافية'],
    reasonsEn: ['All required documents verified and follow-up questions answered'],
  };
}

