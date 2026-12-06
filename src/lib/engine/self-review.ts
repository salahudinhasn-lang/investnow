import type { EngineOutput } from './types';

export interface ReviewItem {
  key: string;
  name: string;
  status: 'ناجح' | 'ملاحظة' | 'مانع';
  detail: string;
  group: 'توازن القوائم' | 'سلامة النموذج' | 'اكتمال البيانات' | 'البوابات والقرار';
}

export interface SelfReview {
  verdict: 'ناجحة' | 'ناجحة بملاحظات' | 'فاشلة';
  blockers: number;
  warnings: number;
  passed: number;
  items: ReviewItem[];
  checkedAt: string;
  engineVersion: string;
}

/**
 * المراجعة الذاتية: تعيد قراءة مخرجات المحرك كما يراها المدقق،
 * وتصنّف كل فحص إلى مانع/ملاحظة/ناجح مع سبب مقروء.
 * لا تُصدر حكمًا جديدًا بالدرجة — تحكم فقط على صلاحية النموذج والبيانات للقرار.
 */
export function buildSelfReview(out: EngineOutput): SelfReview {
  const items: ReviewItem[] = [];
  const groupOf = (key: string): ReviewItem['group'] => {
    if (key === 'balance' || key.startsWith('cash') || key.startsWith('np_')) return 'توازن القوائم';
    if (key.startsWith('axes') || key.startsWith('ind_') || key.startsWith('qsum') || key.startsWith('stage_weights')) return 'سلامة النموذج';
    if (key.startsWith('hist_years') || key.startsWith('coverage') || key.startsWith('question')) return 'اكتمال البيانات';
    return 'البوابات والقرار';
  };

  for (const c of out.checks) {
    const status: ReviewItem['status'] = !c.passed && (c.severity === 'إيقاف' || c.pending)
      ? 'مانع'
      : !c.passed
        ? 'ملاحظة'
        : 'ناجح';
    items.push({ key: c.key, name: c.name, status, detail: c.detail, group: groupOf(c.key) });
  }

  // توازن الميزانية لكل سنة — يُفحص صراحةً حتى يظهر في المراجعة ولو مرّ الفحص المجمّع
  for (const c of out.checks.filter((x) => x.key === 'balance')) {
    if (c.passed) items.unshift({ key: 'balance_ok', name: 'كل السنوات متوازنة (أصول = خصوم + ملكية)', status: 'ناجح', detail: c.detail, group: 'توازن القوائم' });
  }

  for (const a of out.axes) {
    if (a.score === null) {
      items.push({ key: `axis_${a.key}`, name: `محور «${a.name}» بلا درجة`, status: 'مانع', detail: 'لا يمكن احتساب المحور لغياب بيانات كافية', group: 'اكتمال البيانات' });
    }
  }

  const fired = out.gates.filter((g) => g.triggered);
  const noGo = fired.filter((g) => g.category === 'NO_GO');
  const held = fired.filter((g) => g.category === 'HALT');
  if (noGo.length) items.push({ key: 'gates_nogo', name: `بوابات رفض مباشر مشتغلة (${noGo.length})`, status: 'مانع', detail: noGo.map((g) => g.title).join('؛ '), group: 'البوابات والقرار' });
  if (held.length) items.push({ key: 'gates_hold', name: `بوابات إيقاف نهائي مشتغلة (${held.length})`, status: 'مانع', detail: held.map((g) => g.title).join('؛ '), group: 'البوابات والقرار' });
  if (!noGo.length && !held.length) items.push({ key: 'gates_clear', name: 'لا بوابات رفض أو إيقاف مشتغلة', status: 'ناجح', detail: `${fired.length} بوابة مشتغلة من أصل ${out.gates.length}`, group: 'البوابات والقرار' });

  for (const b of out.decision.blockedBy) {
    if (!items.some((i) => i.detail === b)) {
      items.push({ key: `blocked_${b}`, name: 'سبب منع القرار', status: 'مانع', detail: b, group: 'البوابات والقرار' });
    }
  }

  const blockers = items.filter((i) => i.status === 'مانع').length;
  const warnings = items.filter((i) => i.status === 'ملاحظة').length;
  const passed = items.filter((i) => i.status === 'ناجح').length;

  return {
    verdict: blockers > 0 ? 'فاشلة' : warnings > 0 ? 'ناجحة بملاحظات' : 'ناجحة',
    blockers,
    warnings,
    passed,
    items,
    checkedAt: new Date().toISOString(),
    engineVersion: out.engineVersion,
  };
}
