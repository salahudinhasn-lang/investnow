import { AxisResult, CheckResult, DecisionLevel, DecisionOut, GateResult, Reason } from './types';

/**
 * هرم القرار — القسم 9، الترتيب ملزم:
 * 1. توقف (أخطاء فحوص الإيقاف)  2. رفض مباشر  3. رفض — إيقاف نهائي (سقف 4.49)
 * 4. قاعدة H/M  5. استكمال البيانات/التحقق  6. مراجعة لجنة الائتمان
 * 7. تحليل أعمق  8. حدود الدرجة (≥ قبول / قبول بشروط / رفض).
 * لا قرار مع خطأ بيانات أو فحص ناقص أو فحص يدوي معلّق — تُعرض حالة بلا درجة معتمدة.
 */

export interface PyramidInput {
  score: number | null;
  halted: boolean;                 // إيقاف نهائي
  noGo: GateResult[];              // البوابات المشتغلة
  checkBlockers: string[];         // منع إصدار القرار (إيقاف/استكمال/معلّق)
  hm: { triggered: boolean; weightBelow: number; action: string };
  axisNoScore: string[];           // محاور بلا درجة
  coverageViolations: string[];    // تغطية دون الحد
  committeeReasons: Reason[];
  deeperReasons: Reason[];
  conditionalReasons: Reason[];
  pendingManualChecks: string[];
  policy: { accept: number; conditional: number };
}

export function decide(input: PyramidInput): DecisionOut {
  const reasons: Reason[] = [];
  const push = (r: Reason) => { if (!reasons.some((x) => x.key === r.key)) reasons.push(r); };
  let level: DecisionLevel | 'لا قرار';
  let scoreLabel: 'معتمدة' | 'غير معتمدة' = 'معتمدة';
  let blockedBy: string[] = [];

  // المستوى 1: توقف — أخطاء فحوص الإيقاف + منع إصدار القرار
  const stopCheckFailures = input.checkBlockers.filter((b) => b.startsWith('فحص إيقاف'));
  if (stopCheckFailures.length > 0) {
    level = 'توقف';
    scoreLabel = 'غير معتمدة';
    blockedBy = input.checkBlockers;
    for (const b of stopCheckFailures) {
      push({ key: `check_${b}`, title: 'توقف: خطأ في فحوص الإيقاف', detail: b, impact: 900, source: 'فحص', sourceId: b, action: 'تصحيح البيانات قبل إعادة التشغيل', level: 1 });
    }
    return finalize(level, null, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 2: رفض مباشر
  const firedNoGo = input.noGo.filter((g) => g.triggered);
  if (firedNoGo.length > 0) {
    level = 'رفض مباشر (No-Go)';
    scoreLabel = 'غير معتمدة';
    for (const g of firedNoGo) {
      push({ key: g.key, title: `رفض مباشر: ${g.title}`, detail: g.origin === 'يدوي' ? 'بوابة التزام يدوية' : 'بوابة آلية من المصفوفة', impact: 850, source: 'بوابة', sourceId: g.sourceId ?? g.key, action: 'رفض الطلب فورًا', level: 2 });
    }
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 3: رفض — إيقاف نهائي (الدرجة تُسقَّط إلى الحد)
  if (input.halted) {
    level = 'رفض — إيقاف نهائي';
    scoreLabel = 'غير معتمدة';
    push({ key: 'halt_final', title: 'إيقاف نهائي — سقف الدرجة', detail: 'بوابة إيقاف نهائي مشتغلة؛ الدرجة مقيدة بالحد الأدنى للعرض', impact: 800, source: 'بوابة', sourceId: 'ب:إيقاف', action: 'رفض مع إمكانية العودة بعد التصحيح', level: 3 });
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 5 يُقدَّم عمليًا على 4 تطبيقًا للمبدأ الإلزامي: لا قرار مع فحص ناقص أو بيانات ناقصة
  const dataIssues = [
    ...input.axisNoScore.map((a) => `محور بلا درجة: ${a}`),
    ...input.coverageViolations,
    ...input.checkBlockers,
    ...input.pendingManualChecks,
  ];
  if (dataIssues.length > 0) {
    level = 'استكمال البيانات/التحقق';
    blockedBy = dataIssues;
    for (const b of dataIssues) {
      push({ key: `data_${b}`, title: 'استكمال البيانات/التحقق', detail: b, impact: 750, source: 'فحص', sourceId: b, action: 'استكمال قبل إصدار القرار', level: 5 });
    }
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 4: قاعدة H/M (بعد استكمال البيانات — مبدأ «لا قرار مع فحص ناقص»)
  if (input.hm.triggered) {
    level = input.hm.action === 'رفض مباشر' ? 'رفض مباشر (No-Go)' : 'مراجعة لجنة الائتمان (قاعدة H/M)';
    scoreLabel = input.hm.action === 'رفض مباشر' ? 'غير معتمدة' : 'معتمدة';
    push({ key: 'hm_rule', title: `قاعدة H/M: أوزان بنود H/M دون الدرجة 5 = ${(input.hm.weightBelow * 100).toFixed(1)}% > 10%`, detail: `الإجراء من الإعدادات: ${input.hm.action}`, impact: 780, source: 'سياسة', sourceId: 'ب:HM', action: input.hm.action, level: 4 });
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 6: مراجعة لجنة الائتمان (عناية)
  if (input.committeeReasons.length > 0) {
    level = 'مراجعة لجنة الائتمان';
    for (const r of input.committeeReasons) push(r);
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 7: تحليل أعمق
  if (input.deeperReasons.length > 0) {
    level = 'تحليل أعمق مطلوب';
    for (const r of input.deeperReasons) push(r);
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }

  // المستوى 8: حدود الدرجة
  if (input.score === null) {
    level = 'استكمال البيانات/التحقق';
    blockedBy = ['لا توجد درجة كلية'];
    push({ key: 'no_score', title: 'لا توجد درجة كلية', detail: 'لا محاور ذات درجة', impact: 750, source: 'فحص', sourceId: 'ف:الدرجة', action: 'استكمال قبل إصدار القرار', level: 5 });
    return finalize(level, null, scoreLabel, reasons, blockedBy, input);
  }
  if (input.conditionalReasons.length > 0 && input.score >= input.policy.accept) {
    level = 'قبول بشروط';
    for (const r of input.conditionalReasons) push(r);
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }
  if (input.score >= input.policy.accept) {
    level = 'قبول';
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }
  if (input.score >= input.policy.conditional) {
    level = 'قبول بشروط';
    return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
  }
  level = 'رفض';
  return finalize(level, input.score, scoreLabel, reasons, blockedBy, input);
}

function finalize(
  level: DecisionLevel | 'لا قرار', score: number | null, scoreLabel: 'معتمدة' | 'غير معتمدة',
  reasons: Reason[], blockedBy: string[], input: PyramidInput,
): DecisionOut {
  const sorted = [...reasons].sort((a, b) => b.impact - a.impact).slice(0, 15);
  return {
    level,
    recommendation: level,
    score,
    scoreLabel,
    decisiveReason: sorted[0] ?? null,
    reasons: sorted,
    blockedBy,
  };
}

/** أسباب حيّة مرتبة بالأثر (حتى 15) مع منع التكرار بمفتاح السبب */
export function collectReasons(...lists: Reason[][]): Reason[] {
  const seen = new Set<string>();
  const out: Reason[] = [];
  for (const list of lists) {
    for (const r of list) {
      if (seen.has(r.key)) continue; // لا عدّ مزدوج للسبب نفسه في مسار التصعيد
      seen.add(r.key);
      out.push(r);
    }
  }
  return out.sort((a, b) => b.impact - a.impact);
}
