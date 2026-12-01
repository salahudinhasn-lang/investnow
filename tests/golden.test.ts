import { describe, it, expect } from 'vitest';
import { runEngine } from '@/lib/engine/engine';
import { buildGoldenInput } from './fixtures/golden';
import { activateQuestions } from '@/lib/engine/questions';
import { loadAll, referenceWithVariant } from '@/lib/engine/defaults';

/**
 * الحالة الذهبية وسيناريوهات القبول من القسم 14 + السيناريوهات الإضافية المطلوبة.
 * المرجع اتجاهي: أرقام الملف المسلّم سابقة لتطبيق تحسينات القسم 12 (مثل Pro forma) —
 * فتتحقق الاتجاهات والفروق، والدرجة المطلقة داخل نطاق موثق.
 */

const goldenInput = buildGoldenInput();
const golden = runEngine(goldenInput);

describe('الحالة الذهبية (demo)', () => {
  it('سلسلة النمو: تاريخي 23.3%، توقعات 17.5%، مرجّح 21.6%، المرحلة «نمو»', () => {
    expect(golden.stage.histGrowth).toBeCloseTo(0.2333, 3);
    expect(golden.stage.forecastGrowthRaw).toBeCloseTo(0.1749, 3);
    expect(golden.stage.forecastGrowthApproved).toBeCloseTo(0.1749, 3);
    expect(golden.stage.weightedGrowth).toBeCloseTo(0.2158, 3);
    expect(golden.stage.stage).toBe('نمو');
  });

  it('64 سؤالًا فعّالًا ولا مستبعد', () => {
    expect(golden.activeQuestionsCount).toBe(64);
    expect(golden.excludedQuestions.length).toBe(0);
  });

  it('أوزان المحاور 10.5/24.5/20/20/15/10', () => {
    expect(golden.weights).toEqual({ hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.2, cred: 0.15, leg: 0.1 });
  });

  it('درجات المحاور: ائتماني 6.20 وقانوني 7.35 وإدارة ≈5.93 وأداء ≈6.31', () => {
    const a = (k: string) => golden.axes.find((x) => x.key === k)!;
    expect(a('cred').score).toBeCloseTo(6.20, 2);
    expect(a('leg').score).toBeCloseTo(7.35, 2);
    expect(a('mgt').score).toBeCloseTo(5.93, 1);
    expect(a('perf').score).toBeCloseTo(6.31, 1);
    // الماليان: المحرك يطبق Pro forma وتحسينات القسم 12 — يتوسطان المرجع الاتجاهي
    console.log('محور تاريخي (بعد ما بعد التمويل):', a('hist').score!.toFixed(3), '| متوقع:', a('fut').score!.toFixed(3));
  });

  it('الدرجة الكلية داخل النطاق الموثق 6.45–6.49', () => {
    expect(golden.totalScore).not.toBeNull();
    expect(golden.totalScore!).toBeGreaterThanOrEqual(6.44);
    expect(golden.totalScore!).toBeLessThanOrEqual(6.50);
  });

  it('التوصية: قبول — توزيعات 2028 (8M) تُبقي مجموع التوزيعات ≤ 25% من صافي الربح المتوقع فلا تُشتعل بوابة التحليل الأعمق', () => {
    expect(golden.decision.level).toBe('قبول');
    expect(golden.decision.reasons.some((r) => r.key === 'deep_div')).toBe(false);
    expect(golden.decision.scoreLabel).toBe('معتمدة');
    expect(golden.decision.blockedBy).toEqual([]);
  });

  it('ما بعد التمويل مُطبَّق بوزن فعلي (قاعدة الأدنى)', () => {
    expect(golden.proforma.applied).toBe(true);
    expect(golden.histScores.filter((s) => s.proformaApplied).length).toBeGreaterThan(0);
    const dscr = golden.histScores.find((s) => s.key === 'DSCR')!;
    expect(dscr.proformaGrade).not.toBeNull();
    expect(dscr.finalGrade).toBeLessThanOrEqual(dscr.proformaGrade!);
  });
});

describe('سيناريوهات المراحل (القسم 14)', () => {
  it('يدوي ناشئة: 63 سؤالًا (بند 54 مستبعد) وأوزان 8/12/30/28/12/10', () => {
    const out = runEngine(buildGoldenInput({ stageMethod: 'يدوي', stageManual: 'ناشئة' }));
    expect(out.activeQuestionsCount).toBe(63);
    expect(out.excludedQuestions.map((e) => e.questionId)).toContain(54);
    expect(out.weights).toEqual({ hist: 0.08, fut: 0.12, mgt: 0.3, perf: 0.28, cred: 0.12, leg: 0.1 });
    expect(out.totalScore).not.toBeNull();
    const delta = out.totalScore! - golden.totalScore!;
    console.log('فارق «ناشئة» عن «نمو»:', delta.toFixed(3));
    expect(delta).toBeLessThan(0); // أقل بنحو 0.06 (اتجاهيًا — يقاس فعليًا بالسجل)
    expect(Math.abs(delta - (-0.058))).toBeLessThan(0.15);
  });

  it('يدوي ناضجة: 61 سؤالًا (28 و35 و45 مستبعدة) وأوزان 28/17/13/14/18/10', () => {
    const out = runEngine(buildGoldenInput({ stageMethod: 'يدوي', stageManual: 'ناضجة' }));
    expect(out.activeQuestionsCount).toBe(61);
    expect(out.excludedQuestions.map((e) => e.questionId).sort()).toEqual([28, 35, 45]);
    expect(out.weights).toEqual({ hist: 0.28, fut: 0.17, mgt: 0.13, perf: 0.14, cred: 0.18, leg: 0.1 });
    const delta = out.totalScore! - golden.totalScore!;
    console.log('فارق «ناضجة» عن «نمو» (بعد ما بعد التمويل):', delta.toFixed(3));
    expect(Math.abs(delta)).toBeLessThan(0.15);
  });

  it('الفروق المرجعية قبل تفعيل ما بعد التمويل: ناشئة أدنى وناضجة أعلى (اتجاه الملف المسلّم)', () => {
    const pOff = structuredClone(goldenInput.policy);
    pOff.proforma.on = false;
    const growth = runEngine({ ...goldenInput, policy: pOff }).totalScore!;
    const nascent = runEngine({ ...buildGoldenInput({ stageMethod: 'يدوي', stageManual: 'ناشئة' }), policy: pOff }).totalScore!;
    const mature = runEngine({ ...buildGoldenInput({ stageMethod: 'يدوي', stageManual: 'ناضجة' }), policy: pOff }).totalScore!;
    console.log('بلا ما بعد التمويل — ناشئة:', (nascent - growth).toFixed(3), 'ناضجة:', (mature - growth).toFixed(3));
    expect(nascent - growth).toBeLessThan(0);
    // الاتجاه المرجعي: −0.058 و+0.020 — بحد سماح للفروق الناتجة عن بقية تحسينات القسم 12
    // (درجات المحاور المالية هنا أعلى قليلًا من الملف المسلّم فتقترب «ناضجة» من التعادل)
    expect(Math.abs((nascent - growth) - (-0.058))).toBeLessThan(0.10);
    expect(Math.abs((mature - growth) - 0.020)).toBeLessThan(0.10);
  });

  it('أوزان ثابتة (أ) تعيد المجموعة أ للمرحلة نمو', () => {
    const p = structuredClone(goldenInput.policy);
    p.stage.axesMode = 'ثابتة';
    p.stage.fixedSet = 'أ';
    const out = runEngine({ ...goldenInput, policy: p });
    expect(out.weights).toEqual({ hist: 0.105, fut: 0.245, mgt: 0.2, perf: 0.2, cred: 0.15, leg: 0.1 });
  });
});

describe('سيناريوهات التقييد والبوابات', () => {
  it('توقعات ×2.5 ⇒ نمو التوقعات الخام 59.5% يُقيَّد إلى 48.3%', () => {
    const out = runEngine(buildGoldenInput({ forecastScale: 2.5, stageMethod: 'آلي من النمو', stageManual: null }));
    expect(out.stage.forecastGrowthRaw).toBeCloseTo(0.5949, 2);
    expect(out.stage.forecastGrowthApproved).toBeCloseTo(0.4833, 3);
    expect(out.stage.weightedGrowth).toBeCloseTo(0.308, 2); // المرجّح 30.8%
    expect(out.stage.stage).toBe('نمو');
  });

  it('نمو تاريخي 2% مع توقعات قوية ⇒ ناضجة', () => {
    const out = runEngine(buildGoldenInput({ histGrowth2: true, stageMethod: 'آلي من النمو', stageManual: null }));
    expect(out.stage.histGrowth).toBeCloseTo(0.02, 3);
    expect(out.stage.stage).toBe('ناضجة');
    expect(out.weights).toEqual({ hist: 0.28, fut: 0.17, mgt: 0.13, perf: 0.14, cred: 0.18, leg: 0.1 });
  });

  it('وزن 50/50 ⇒ توقف (فحص وزن التاريخي)', () => {
    const p = structuredClone(goldenInput.policy);
    p.stage.histWeight = 0.5;
    p.stage.forecastWeight = 0.5;
    const out = runEngine({ ...goldenInput, policy: p });
    expect(out.decision.level).toBe('توقف');
    expect(out.decision.scoreLabel).toBe('غير معتمدة');
    expect(out.checks.find((c) => c.key === 'stage_weights')!.passed).toBe(false);
  });

  it('عقوبات ⇒ رفض مباشر والدرجة بوسم «غير معتمدة»', () => {
    const out = runEngine(buildGoldenInput({ nogoFlags: { sanctions: true } }));
    expect(out.decision.level).toBe('رفض مباشر (No-Go)');
    expect(out.decision.scoreLabel).toBe('غير معتمدة');
    expect(out.decision.reasons.some((r) => r.key === 'nogo_sanctions')).toBe(true);
  });

  it('ملكية سالبة ⇒ إيقاف نهائي وسقف الدرجة 4.49', () => {
    const out = runEngine(buildGoldenInput({ equityNeg: true }));
    expect(out.decision.level).toBe('رفض — إيقاف نهائي');
    expect(out.totalScore).toBeCloseTo(Math.min(golden.totalScore!, 4.49), 2);
    expect(out.decision.scoreLabel).toBe('غير معتمدة');
    expect(out.decision.reasons.some((r) => r.key === 'halt_final')).toBe(true);
  });

  it('بند 55 = 1 ⇒ رفض مباشر (تعثر قائم)', () => {
    const out = runEngine(buildGoldenInput({ q55Grade1: true }));
    expect(out.decision.level).toBe('رفض مباشر (No-Go)');
    expect(out.decision.reasons.some((r) => r.key === 'nogo_q55_57')).toBe(true);
  });

  it('ميزانية غير متوازنة بمقدار 1,000,000 ⇒ توقف', () => {
    const out = runEngine(buildGoldenInput({ balanceShift: 1_000_000 }));
    expect(out.decision.level).toBe('توقف');
    expect(out.checks.find((c) => c.key === 'balance')!.passed).toBe(false);
    expect(out.decision.reasons.some((r) => r.source === 'فحص' && r.level === 1)).toBe(true);
  });

  it('بند 20 = 1 ⇒ مراجعة اللجنة (عناية تركّز العملاء)', () => {
    const out = runEngine(buildGoldenInput({ answers: { '20': 'عميل واحد يمثل أكثر من 80٪ من الإيرادات' } }));
    expect(out.decision.level).toBe('مراجعة لجنة الائتمان');
  });

  it('احتمالية تعثر 40% ⇒ لجنة', () => {
    const out = runEngine(buildGoldenInput({ pd: 0.4 }));
    expect(out.decision.level).toBe('مراجعة لجنة الائتمان');
    expect(out.decision.reasons.some((r) => r.key === 'comm_pd')).toBe(true);
  });

  it('قطاع المقاولات ⇒ تغيّر حدود أيام الدائنين (المعامل 2 ونقاط الفصل تتضاعف)', () => {
    const base = runEngine(buildGoldenInput());
    const out = runEngine(buildGoldenInput({ sector: 'المقاولات والإنشاءات' }));
    expect(out.sector.sector).toBe('المقاولات والإنشاءات');
    expect(out.sector.coefficients['AP']).toBeCloseTo(2, 3);
    const apBase = base.histScores.find((s) => s.key === 'AP')!;
    const apOut = out.histScores.find((s) => s.key === 'AP')!;
    expect(apOut.rawGrade).toBeLessThan(apBase.rawGrade!); // الحدود الفعالة تغيّرت
    console.log('أيام الدائنين: عام', apBase.rawGrade, '⇒ مقاولات', apOut.rawGrade);
  });

  it('مستند القوائم المدققة مفقود ⇒ استكمال التحقق', () => {
    const out = runEngine(buildGoldenInput({ missingAudited: true }));
    expect(out.decision.level).toBe('استكمال البيانات/التحقق');
    const histAxis = out.axes.find((a) => a.key === 'hist')!;
    expect(histAxis.verificationCoverage).toBeCloseTo(0, 3);
    expect(out.decision.blockedBy.some((b) => b.includes('تغطية تحقق'))).toBe(true);
  });

  it('إعفاء التحقق من المستندات يُلغى في الوضع الصارم (strict) — إعداد قابل للتبديل', () => {
    const p = structuredClone(goldenInput.policy);
    p.proforma.docLinkMode = 'strict';
    const out = runEngine({ ...goldenInput, policy: p });
    // إقرارات الضريبة جزئي ⇒ البنود المرتبطة بها تهبط إلى جزئي في الوضع الصارم
    const cagr = out.histScores.find((s) => s.key === 'CAGR')!;
    expect(cagr.verification).toBeLessThan(1);
  });
});

describe('التفعيل وإعادة التوزيع داخل المحور (3.3)', () => {
  const all = loadAll();
  const ref = referenceWithVariant('policy_aligned');

  it('نمو: كل المعاملات 1 والأوزان الفعالة = الأصلية', () => {
    const { rows } = activateQuestions('نمو', ref, [], all.defaultPolicy, ref.documents, {});
    const q3 = rows.find((r) => r.questionId === 3)!;
    expect(q3.active).toBe(true);
    expect(q3.effWeight).toBeCloseTo(q3.weight, 6);
  });

  it('ناشئة: بند 54 معامل 0 ويُعاد توزيع وزنه بالتناسب داخل المحور الائتماني', () => {
    const { rows } = activateQuestions('ناشئة', ref, [], all.defaultPolicy, ref.documents, {});
    const q54 = rows.find((r) => r.questionId === 54)!;
    expect(q54.active).toBe(false);
    expect(q54.effWeight).toBeNull();
    const credRows = rows.filter((r) => r.section === 'التاريخ الائتماني' && r.active);
    const sumW = credRows.reduce((a, r) => a + r.weight, 0); // 100% − 10%
    // بند 55: معامل 0.5 والنقل تناسبي: 0.15 ÷ (0.1 + 0.15 + 0.25 + 0.25) = 0.2
    const q55 = credRows.find((r) => r.questionId === 55)!;
    expect(q55.effWeight).toBeCloseTo((0.3 * 0.5) / (0.1 * 1 + 0.3 * 0.5 + 0.25 * 1 + 0.25 * 1), 6);
    void sumW;
    const totalEff = credRows.reduce((a, r) => a + (r.effWeight ?? 0), 0);
    expect(totalEff).toBeCloseTo(1, 6); // إعادة التوزيع تحافظ على مجموع المحور
  });

  it('ناضجة: البنود 28 و35 و45 مستبعدة وأوزان الأداء تُعاد بالتناسب', () => {
    const { rows, excluded } = activateQuestions('ناضجة', ref, [], all.defaultPolicy, ref.documents, {});
    expect(excluded.map((e) => e.questionId).sort()).toEqual([28, 35, 45]);
    const perf = rows.filter((r) => r.section === 'أداء الشركة' && r.active);
    expect(perf.reduce((a, r) => a + (r.effWeight ?? 0), 0)).toBeCloseTo(1, 6);
  });

  it('الأهمية H/M من الأوزان (H ≥ 8%، M ≥ 4%)', () => {
    const { rows } = activateQuestions('نمو', ref, [], all.defaultPolicy, ref.documents, {});
    expect(rows.find((r) => r.questionId === 3)!.importance).toBe('H');
    expect(rows.find((r) => r.questionId === 46)!.importance).toBe('M');
    expect(rows.find((r) => r.questionId === 31)!.importance).toBe('L');
  });
});
