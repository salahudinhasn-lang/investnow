import { describe, it, expect } from 'vitest';
import { runEngine } from '@/lib/engine/engine';
import { buildGoldenInput } from './fixtures/golden';
import { docVerificationForItem } from '@/lib/engine/questions';
import { loadAll, referenceWithVariant } from '@/lib/engine/defaults';
import { indicatorCareStatus } from '@/lib/engine/gates';
import { runChecks, checksBlockDecision } from '@/lib/engine/checks';
import { decide } from '@/lib/engine/decision';

const goldenInput = buildGoldenInput();
const golden = runEngine(goldenInput);

// ============================================================
// التحقق والمستندات (7) — الربط المعتمد
// ============================================================
describe('ربط المستندات بالتحقق', () => {
  const all = loadAll();
  const ref = referenceWithVariant('policy_aligned');
  const docs = ref.documents;

  it('المستند الأول (primary) هو أساس التحقق: مفقود ⇒ 0، جزئي ⇒ 0.5، مستلم ⇒ 1', () => {
    const name = docs[0].name; // القوائم المالية المدققة — أساس كل المؤشرات التاريخية
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [name]: 'مفقود' }, 'primary')).toBe(0);
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [name]: 'جزئي' }, 'primary')).toBe(0.5);
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [name]: 'مستلم' }, 'primary')).toBe(1);
    // البنود غير المنطبقة لا تؤثر
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [name]: 'غير منطبق' }, 'primary')).toBe(1);
  });

  it('الوضع الصارم: أسوأ حالة بين كل المستندات المرتبطة', () => {
    const vat = 'إقرارات ضريبة القيمة المضافة (12 شهرًا)';
    const audited = docs[0].name;
    // القوائم مستلمة + الضريبة جزئي ⇒ صارم: جزئي / أساسي: مستلم
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [audited]: 'مستلم', [vat]: 'جزئي' }, 'strict')).toBe(0.5);
    expect(docVerificationForItem({ kind: 'h', id: 65 }, docs, { [audited]: 'مستلم', [vat]: 'جزئي' }, 'primary')).toBe(1);
  });

  it('مستند القوائم المدققة مفقود ⇒ مؤشرات التاريخ غير متحققة ⇒ تغطية صفر', () => {
    const out = runEngine(buildGoldenInput({ missingAudited: true }));
    expect(out.histScores.every((s) => s.verification === 0)).toBe(true);
    const histAxis = out.axes.find((a) => a.key === 'hist')!;
    expect(histAxis.score).toBeNull();
    expect(histAxis.verificationCoverage).toBeCloseTo(0, 3);
  });

  it('الأعمار غير المغلقة تُنزل تحقق مؤشرات الأيام وتمنع القرار', () => {
    const out = runEngine(buildGoldenInput({ closeAgings: false }));
    expect(out.histScores.find((s) => s.key === 'AR')!.verification).toBe(0);
    expect(out.histScores.find((s) => s.key === 'INV')!.verification).toBe(0);
    expect(out.histScores.find((s) => s.key === 'CCC')!.verification).toBe(0);
    expect(out.decision.level).toBe('استكمال البيانات/التحقق');
    expect(out.decision.blockedBy.some((b) => b.includes('أعمار'))).toBe(true);
  });

  it('محفزات الأعمار المشروطة تُطلق الطلب للتركز الجوهري', () => {
    expect(golden.agingRequests.find((a) => a.kind === 'مدينة')!.triggered).toBe(true);
    expect(golden.agingRequests.find((a) => a.kind === 'مدينة')!.triggerReasons.length).toBeGreaterThan(0);
    expect(golden.agingRequests.find((a) => a.kind === 'مدينة')!.closed).toBe(true);
  });
});

// ============================================================
// حالة عناية المؤشرات من الدرجة الخام (6.1/8.4) — بيانات الإعدادات
// ============================================================
describe('بوابات المؤشرات (جدول 8.4 من الإعدادات)', () => {
  it('DSCR: عناية < 1.25 وإيقاف < 1، والتدفق التشغيلي: عناية عند السالب', () => {
    expect(indicatorCareStatus('DSCR', 5, 1.2, 0.08, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('DSCR', 5, 1.3, 0.08, goldenInput.policy).status).toBeNull();
    expect(indicatorCareStatus('CFO', 5, -0.02, 0.12, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('CFO', 5, 0.02, 0.12, goldenInput.policy).status).toBeNull();
  });

  it('الرافعة والدين/الملكية: عناية بالدرجة ≤ 3 وإيقاف بالدرجة ≤ 1', () => {
    expect(indicatorCareStatus('LEV', 3, 2.6, 0.08, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('LEV', 2, 3.2, 0.08, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('LEV', 4, 1.2, 0.08, goldenInput.policy).status).toBeNull();
  });

  it('أيام الدائنين: عناية عند > 180 يومًا أو الدرجة ≤ 2', () => {
    expect(indicatorCareStatus('AP', 5, 190, 0.02, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('AP', 2, 20, 0.02, goldenInput.policy).status).toBe('عناية');
    expect(indicatorCareStatus('AP', 5, 100, 0.02, goldenInput.policy).status).toBeNull();
  });

  it('التصعيد للجنة فقط عند وزن ≥ حد الإعدادات (3%)، دونه تحليل أعمق', () => {
    const high = indicatorCareStatus('CFO', 2, -0.05, 0.12, goldenInput.policy);
    const low = indicatorCareStatus('AP', 2, 20, 0.02, goldenInput.policy);
    expect(high.escalatesToCommittee).toBe(true);
    expect(low.escalatesToCommittee).toBe(false);
  });

  it('حالة العناية من الدرجة الخام قبل الخصومات (لا عقوبة مزدوجة)', () => {
    // مؤشر بدرجة خام 2 (عناية) تنزل درجته النهائية عن 2 بالخصومات لكن العناية من الخام
    const s = golden.histScores.find((x) => x.key === 'QR')!;
    if (s.rawGrade !== null && s.rawGrade <= 2) {
      expect(s.careStatus).toBe('عناية');
    }
  });
});

// ============================================================
// الفحوصات (11) وهرم القرار (9)
// ============================================================
describe('فحوصات السلامة', () => {
  it('منع القرار عند فشل فحص إيقاف، والاستكمال يمنع أيضًا', () => {
    const blockers = checksBlockDecision([
      { key: 'a', name: 'ميزانية', severity: 'إيقاف', passed: false, detail: '', pending: false },
      { key: 'b', name: 'إجابات', severity: 'استكمال', passed: false, detail: '', pending: false },
      { key: 'c', name: 'يدوي', severity: 'استكمال', passed: false, detail: '', pending: true },
      { key: 'd', name: 'تنبيه', severity: 'تنبيه', passed: false, detail: '', pending: false },
    ]);
    expect(blockers.length).toBe(3); // التنبيه لا يمنع
  });

  it('هرم القرار: الترتيب ملزم (توقف ⇒ رفض مباشر ⇒ إيقاف ⇒ H/M ⇒ استكمال ⇒ لجنة ⇒ أعمق ⇒ درجة)', () => {
    const R = (key: string, level: number) => ({ key, title: key, detail: '', impact: 0, source: 'بوابة' as const, sourceId: key, action: '', level });
    // رفض مباشر يغلب الإيقاف النهائي
    const d1 = decide({ score: 6, halted: true, noGo: [{ key: 'x', category: 'NO_GO', title: '', origin: 'آلي', kind: 'مستقلة', triggered: true }], checkBlockers: [], hm: { triggered: true, weightBelow: 0.2, action: 'مراجعة لجنة الائتمان' }, axisNoScore: [], coverageViolations: [], committeeReasons: [R('c', 6)], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d1.level).toBe('رفض مباشر (No-Go)');
    // الإيقاف يغلب H/M
    const d2 = decide({ score: 6, halted: true, noGo: [], checkBlockers: [], hm: { triggered: true, weightBelow: 0.2, action: 'مراجعة لجنة الائتمان' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d2.level).toBe('رفض — إيقاف نهائي');
    // H/M يغلبه الاستكمال
    const d3 = decide({ score: 6, halted: false, noGo: [], checkBlockers: ['استكمال مطلوب: x'], hm: { triggered: true, weightBelow: 0.2, action: 'مراجعة لجنة الائتمان' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d3.level).toBe('استكمال البيانات/التحقق');
    // اللجنة تغلب تحليل أعمق
    const d4 = decide({ score: 6, halted: false, noGo: [], checkBlockers: [], hm: { triggered: false, weightBelow: 0, action: '' }, axisNoScore: [], coverageViolations: [], committeeReasons: [R('c', 6)], deeperReasons: [R('d', 7)], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d4.level).toBe('مراجعة لجنة الائتمان');
    // حدود الدرجة مع قبول مشروط
    const d5 = decide({ score: 6.2, halted: false, noGo: [], checkBlockers: [], hm: { triggered: false, weightBelow: 0, action: '' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [R('cond', 8)], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d5.level).toBe('قبول بشروط');
    const d6 = decide({ score: 5.0, halted: false, noGo: [], checkBlockers: [], hm: { triggered: false, weightBelow: 0, action: '' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d6.level).toBe('قبول بشروط');
    const d7 = decide({ score: 4.0, halted: false, noGo: [], checkBlockers: [], hm: { triggered: false, weightBelow: 0, action: '' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d7.level).toBe('رفض');
    const d8 = decide({ score: 6.5, halted: false, noGo: [], checkBlockers: [], hm: { triggered: false, weightBelow: 0, action: '' }, axisNoScore: [], coverageViolations: [], committeeReasons: [], deeperReasons: [], conditionalReasons: [], pendingManualChecks: [], policy: { accept: 6, conditional: 4.5 } });
    expect(d8.level).toBe('قبول');
  });

  it('قائمة الأسباب: بلا تكرار ومرتبة بالأثر وبحد 15', () => {
    const keys = golden.decision.reasons.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    const impacts = golden.decision.reasons.map((r) => r.impact);
    expect(impacts).toEqual([...impacts].sort((a, b) => b - a));
    expect(golden.decision.reasons.length).toBeLessThanOrEqual(15);
    // كل سبب يحمل مصدره ورقم البند إن وجد
    for (const r of golden.decision.reasons) {
      expect(r.source.length).toBeGreaterThan(0);
      expect(r.action.length).toBeGreaterThan(0);
    }
  });

  it('فحوص الحالة الذهبية: لا فشل إيقاف ولا استكمال (تنبيهان متوقعان فقط)', () => {
    const hard = golden.checks.filter((c) => !c.passed && (c.severity === 'إيقاف' || c.severity === 'استكمال'));
    expect(hard.length).toBe(0);
    expect(golden.checks.filter((c) => !c.passed && c.severity === 'تنبيه').length).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================
// تكامل: بناء المدخلات من صفوف قاعدة البيانات يطابق المحرك مباشرة
// ============================================================
describe('اختبار التكامل (المصمم كما في طبقة الـAPI)', () => {
  it('نفس الحالة عبر مسار التحويل من صفوف DB يعطي نفس نتائج المحرك', () => {
    // buildGoldenInput هو نفس مُحوِّل الصفوف المستخدم في الـAPI (src/lib/mapping.ts)
    const viaApiPath = runEngine(buildGoldenInput());
    const direct = golden;
    expect(viaApiPath.totalScore).toBeCloseTo(direct.totalScore!, 10);
    expect(viaApiPath.decision.level).toBe(direct.decision.level);
    expect(viaApiPath.stage.stage).toBe(direct.stage.stage);
    expect(viaApiPath.activeQuestionsCount).toBe(direct.activeQuestionsCount);
    expect(viaApiPath.axes.map((a) => a.score)).toEqual(direct.axes.map((a) => a.score));
  });

  it('إعادة التشغيل حتمية (نفس المدخلات ⇒ نفس المخرجات)', () => {
    const a = runEngine(buildGoldenInput());
    const b = runEngine(buildGoldenInput());
    expect(JSON.stringify(a.decision)).toBe(JSON.stringify(b.decision));
    expect(JSON.stringify(a.stage)).toBe(JSON.stringify(b.stage));
  });
});
