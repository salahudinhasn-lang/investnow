'use client';

import { Badge, AxisChart, Card, Num, Pct, StatBox } from '@/components/ui';
import { SelfReviewCard } from '@/components/SelfReviewCard';
import { NoOutput } from '../Workspace';
import type { EngineOutput } from '@/lib/engine/types';

export default function ResultsTab({ output, applicationId }: { output: EngineOutput | null; applicationId: string }) {
  if (!output) return <NoOutput hint="شغّل المحرك لعرض لوحة النتائج الكاملة" />;
  const d = output.decision;
  const unlabeled = d.scoreLabel === 'غير معتمدة';
  const blocked = d.blockedBy.length > 0;

  return (
    <div className="space-y-3">
      <SelfReviewCard applicationId={applicationId} />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatBox label="الدرجة الكلية" value={output.totalScore === null ? '—' : output.totalScore.toFixed(2)} hint="من 9" />
        <StatBox label="وسم الدرجة" value={d.scoreLabel} color={unlabeled ? 'red' : 'green'} hint={blocked ? 'عند الرفض/الخطأ' : undefined} />
        <StatBox label="التوصية" value={<span className="text-sm">{d.level}</span>} />
        <StatBox label="الأسئلة الفعّالة" value={output.activeQuestionsCount} hint={`مستبعدة: ${output.excludedQuestions.map((e) => e.questionId).join('، ') || 'لا شيء'}`} />
        <StatBox label="ما بعد التمويل" value={output.proforma.applied ? 'مطبَّق' : 'لا'} color={output.proforma.applied ? 'amber' : 'gray'} hint={output.proforma.applied ? `قسط سنوي ${(output.proforma.annualPayment ?? 0).toLocaleString('ar-SA')}` : undefined} />
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <Card title="درجات المحاور والأوزان الفعالة">
          <AxisChart axes={output.axes.map((a) => ({ name: a.name, score: a.score, weight: a.weight }))} />
          <div className="scroll-x mt-3">
            <table className="tbl">
              <thead><tr><th>المحور</th><th>الوزن الفعال</th><th>الدرجة</th><th>تغطية التحقق</th><th>تغطية البيانات</th><th>البنود</th></tr></thead>
              <tbody>
                {output.axes.map((a) => (
                  <tr key={a.key}>
                    <td className="font-semibold">{a.name}</td>
                    <td><Pct value={a.weight} /></td>
                    <td className="font-bold"><Num value={a.score} /></td>
                    <td><Pct value={a.verificationCoverage} /></td>
                    <td><Pct value={a.dataCoverage} /></td>
                    <td className="num">{a.scoredCount}/{a.itemsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="السبب الحاسم وقائمة الأسباب الحيّة (مرتبة بالأثر، حتى 15)">
          {d.decisiveReason && (
            <div className="border border-brand-200 bg-brand-50 rounded-lg p-3 mb-2">
              <Badge color="blue">السبب الحاسم</Badge>
              <div className="font-bold text-sm mt-1">{d.decisiveReason.title}</div>
              <div className="text-xs text-slate-500">
                المصدر: {d.decisiveReason.source} {d.decisiveReason.sourceId} {d.decisiveReason.itemNo ? `· البند ${d.decisiveReason.itemNo}` : ''} — الإجراء: {d.decisiveReason.action}
              </div>
            </div>
          )}
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>#</th><th>السبب</th><th>المصدر</th><th>الإجراء</th><th>الأثر</th></tr></thead>
              <tbody>
                {d.reasons.map((r, i) => (
                  <tr key={r.key}>
                    <td className="num">{i + 1}</td>
                    <td className="font-semibold">{r.title}{r.detail && <div className="text-xs text-slate-400 font-normal">{r.detail}</div>}</td>
                    <td className="text-xs">{r.source} <span className="num">{r.sourceId}</span>{r.itemNo ? ` · بند ${r.itemNo}` : ''}</td>
                    <td className="text-xs">{r.action}</td>
                    <td className="num">{r.impact}</td>
                  </tr>
                ))}
                {d.reasons.length === 0 && <tr><td colSpan={5} className="text-center text-slate-400 py-4">لا أسباب</td></tr>}
              </tbody>
            </table>
          </div>
          {blocked && (
            <div className="mt-2 text-xs text-red-700">
              منع إصدار القرار: {d.blockedBy.join(' | ')}
            </div>
          )}
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <Card title="بوابات مؤشرات ما بعد التمويل والقطاع">
          <div className="text-sm space-y-1">
            <div>القطاع: <b>{output.sector.sector}</b> {output.sector.applied ? '' : '(محايد)'}</div>
            {Object.keys(output.sector.coefficients).length > 0 && (
              <div className="num text-xs text-slate-500" dir="ltr">
                {Object.entries(output.sector.coefficients).map(([k, v]) => `${k}: ${v.toFixed(2)}`).join(' · ')}
              </div>
            )}
            {output.sector.notes.map((n, i) => <div key={i} className="text-xs text-amber-700">{n}</div>)}
            {output.proforma.notes.map((n, i) => <div key={i} className="text-xs text-slate-500">{n}</div>)}
            {output.proforma.applied && (
              <div className="text-xs">
                بعد التمويل — LEV: <Num value={output.proforma.values.lev} /> · GEAR: <Num value={output.proforma.values.gear} /> · ICR: <Num value={output.proforma.values.icr} /> · DSCR: <Num value={output.proforma.values.dscr} />
              </div>
            )}
          </div>
        </Card>

        <Card title="قرارات التحسين المنفّذة (21) — الخيار الحي ومبرره">
          <div className="text-xs text-slate-500 mb-2">
            مع التحسينات المنفّذة (12–21) تتغير الدرجة المطلقة قليلًا عن الملف المسلّم — الاتجاه والفروق بين المراحل هما المرجع.
          </div>
          <div className="scroll-x max-h-64 overflow-y-auto">
            <table className="tbl">
              <thead><tr><th>#</th><th>القرار</th><th>الخيار المعتمد</th><th>السبب</th></tr></thead>
              <tbody>
                {IMPROVEMENTS.map((r) => (
                  <tr key={r.no}>
                    <td className="num">{r.no}</td>
                    <td className="font-semibold">{r.decision}</td>
                    <td>{r.chosen}</td>
                    <td className="text-xs text-slate-500">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="الفحوصات (القسم 11)">
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>الفحص</th><th>الشدة</th><th>النتيجة</th><th>التفصيل</th></tr></thead>
            <tbody>
              {output.checks.map((c) => (
                <tr key={c.key}>
                  <td className="font-semibold">{c.name}</td>
                  <td><Badge color={c.severity === 'إيقاف' ? 'red' : c.severity === 'استكمال' ? 'amber' : 'gray'}>{c.severity}</Badge></td>
                  <td><Badge color={c.passed ? 'green' : 'red'}>{c.passed ? 'ناجح' : 'فاشل'}</Badge>{c.pending && ' (يدوي معلّق)'}</td>
                  <td className="text-xs text-slate-500">{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// قرارات التحسين المنفّذة (12) — نص الوثيقة للعرض (بيانات لا أرقام تشغيلية)
const IMPROVEMENTS = [
  { no: 1, decision: 'عقوبة التذبذب', chosen: 'إعفاء المسار المتحسن', reason: 'تعاقب التحسن المنتظم' },
  { no: 2, decision: 'حالة العناية', chosen: 'من الدرجة الخام + حد وزن للتصعيد', reason: 'عقوبة مزدوجة' },
  { no: 3, decision: 'وزن التوقعات عند قصر التاريخ', chosen: 'لا ينتقل', reason: 'لا اعتماد أكبر على غير المتحقق' },
  { no: 4, decision: 'مؤشرات بعد التمويل', chosen: 'أ: بوزن فعلي (الأدنى)', reason: 'طلب التمويل نفسه يغيّر الرافعة' },
  { no: 5, decision: 'المستندات والتحقق', chosen: 'ربط تلقائي', reason: 'فقد المستند ينزل التحقق' },
  { no: 6, decision: 'سبب القرار', chosen: 'قائمة حيّة على اللوحة', reason: 'تتبع أمام اللجنة' },
  { no: 7, decision: 'الدرجة عند الرفض المباشر', chosen: 'إبقاؤها مع «غير معتمدة»', reason: 'تجنب الإيحاء بالقبول' },
  { no: 8, decision: 'تكرار النمو', chosen: 'CAGR فعلي من القوائم', reason: 'المؤشر 1 كان LTM مكررًا' },
  { no: 9, decision: 'قاعدة H/M', chosen: 'لجنة بدل رفض', reason: 'ست بنود متوسطة ترفض شركة جيدة' },
  { no: 10, decision: 'العد المزدوج', chosen: 'الأسباب المتميزة فقط', reason: 'تضخيم مسار اللجنة' },
  { no: 11, decision: 'احتمالية التعثر', chosen: 'بوابة فقط', reason: 'لا نموذج معتمد' },
  { no: 12, decision: 'السيناريوهات', chosen: 'فحص انحدار حي', reason: 'اللقطات الثابتة لا تكشف الانحدار' },
  { no: 13, decision: 'ضغط المقياس', chosen: 'مؤشر تشبع وتنبيه', reason: 'معايرة لاحقة' },
  { no: 14, decision: 'ملكية متوقعة سالبة', chosen: 'بوابة لجنة', reason: 'الفحص كان على آخر سنة' },
  { no: 15, decision: 'اقتراض/توزيعات', chosen: 'حد أهمية', reason: 'تُفعّل لأي قيمة' },
  { no: 16, decision: 'تدهور حديث', chosen: 'إنذار لـH/M', reason: 'المتوسط المرجّح يؤخر' },
  { no: 17, decision: 'مطابقة النقد', chosen: '1% بدل 5%', reason: 'التسامح واسع' },
  { no: 18, decision: 'حقول بلا مرجع', chosen: 'ربط القطاع/النوع/المدة بالمحرك', reason: 'لا حقل بلا أثر' },
  { no: 19, decision: 'حدود داخل الصيغ', chosen: 'نُقلت للإعدادات', reason: 'شفافية' },
  { no: 20, decision: 'المرجع القطاعي', chosen: '17 قطاعًا (اختبار)', reason: 'المشكلة 2' },
  { no: 21, decision: 'أوزان المراحل والتدفق 12%', chosen: 'تفعيل المراحل؛ تدفق 12% مع تنبيه', reason: 'المشكلة 3' },
];
