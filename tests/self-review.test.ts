import { describe, it, expect } from 'vitest';
import { buildSelfReview } from '../src/lib/engine/self-review';
import type { EngineOutput } from '../src/lib/engine/types';

function fake(overrides: Partial<EngineOutput> = {}): EngineOutput {
  return {
    indicators: { histPerYear: {}, forecastPerYear: {} },
    stage: {} as never,
    weights: {} as never,
    activation: [],
    activeQuestionsCount: 64,
    excludedQuestions: [],
    histScores: [],
    forecastScores: [],
    proforma: {} as never,
    sector: {} as never,
    axes: [
      { key: 'financial_hist', name: 'المالي التاريخي', weight: 0.105, score: 6, verificationCoverage: 1, dataCoverage: 1, scoredCount: 5, itemsCount: 5 },
      { key: 'management', name: 'الإدارة', weight: 0.2, score: 6, verificationCoverage: 1, dataCoverage: 1, scoredCount: 5, itemsCount: 5 },
    ] as never,
    totalScore: 6.4,
    gates: [
      { key: 'nogo_1', category: 'NO_GO', title: 'عقوبات', origin: 'يدوي', kind: 'مستقلة', triggered: false },
      { key: 'halt_equity', category: 'HALT', title: 'حقوق ملكية سالبة', origin: 'آلي', kind: 'مستقلة', triggered: false },
    ],
    checks: [
      { key: 'balance', name: 'فرق الميزانية', severity: 'إيقاف', passed: true, detail: 'أسوأ فرق 0', pending: false },
      { key: 'cash_match', name: 'مطابقة النقد', severity: 'تنبيه', passed: true, detail: 'سليم', pending: false },
    ],
    reasons: [],
    decision: { level: 'قبول', scoreLabel: 'معتمدة', reasons: [], blockedBy: [], decisiveReason: null } as never,
    hmRule: { triggered: false, weightBelow: 0, threshold: 0.1, action: '' },
    agingRequests: [],
    engineVersion: 'test',
    ...overrides,
  } as EngineOutput;
}

describe('المراجعة الذاتية', () => {
  it('ناجحة عند توازن القوائم وسلامة الفحوصات', () => {
    const r = buildSelfReview(fake());
    expect(r.verdict).toBe('ناجحة');
    expect(r.blockers).toBe(0);
  });

  it('فاشلة عند فشل فحص إيقاف مثل الميزانية غير المتوازنة', () => {
    const out = fake();
    out.checks = [{ key: 'balance', name: 'فرق الميزانية', severity: 'إيقاف', passed: false, detail: 'فرق 5000', pending: false }];
    const r = buildSelfReview(out);
    expect(r.verdict).toBe('فاشلة');
    expect(r.items.some((i) => i.key === 'balance' && i.status === 'مانع')).toBe(true);
  });

  it('فاشلة عند بوابة رفض مباشر مشتغلة', () => {
    const out = fake();
    out.gates = [{ key: 'nogo_1', category: 'NO_GO', title: 'عقوبات', origin: 'يدوي', kind: 'مستقلة', triggered: true }];
    const r = buildSelfReview(out);
    expect(r.verdict).toBe('فاشلة');
    expect(r.items.some((i) => i.key === 'gates_nogo')).toBe(true);
  });

  it('ناجحة بملاحظات عند فحص تنبيه فاشل فقط', () => {
    const out = fake();
    out.checks = [
      { key: 'balance', name: 'فرق الميزانية', severity: 'إيقاف', passed: true, detail: '0', pending: false },
      { key: 'cash_match', name: 'مطابقة النقد', severity: 'تنبيه', passed: false, detail: 'فرق 2%', pending: false },
    ];
    const r = buildSelfReview(out);
    expect(r.verdict).toBe('ناجحة بملاحظات');
    expect(r.warnings).toBe(1);
  });

  it('يعتبر المحور بلا درجة مانعًا', () => {
    const out = fake();
    out.axes = [{ key: 'x', name: 'محور', weight: 0.1, score: null, verificationCoverage: null, dataCoverage: 0, scoredCount: 0, itemsCount: 3 }] as never;
    expect(buildSelfReview(out).verdict).toBe('فاشلة');
  });
});
