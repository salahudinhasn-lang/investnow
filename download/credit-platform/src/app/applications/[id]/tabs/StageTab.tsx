'use client';

import { Badge, Card, Pct } from '@/components/ui';
import { NoOutput } from '../Workspace';
import type { Detail } from '../Workspace';
import type { EngineOutput } from '@/lib/engine/types';

export default function StageTab({ detail, output, patch, canWrite }: {
  detail: Detail;
  output: EngineOutput | null;
  patch: (data: Record<string, unknown>) => Promise<void>;
  canWrite: boolean;
}) {
  const c = detail.application.company;
  const st = output?.stage;

  const steps = st ? [
    ['النمو التاريخي', st.histGrowth === null ? '—' : (st.histGrowth * 100).toFixed(1) + '%', st.histWeightUsed === null ? '' : `وزن ${st.histWeightUsed}`],
    ['نمو التوقعات (خام)', st.forecastGrowthRaw === null ? '—' : (st.forecastGrowthRaw * 100).toFixed(1) + '%', 'CAGR من آخر تاريخية إلى آخر توقع'],
    ['سقف التفاؤل', st.forecastCapApplied === null ? '—' : (st.forecastCapApplied * 100).toFixed(1) + '%', 'التاريخي + 25% (من الإعدادات)'],
    ['نمو التوقعات المعتمد', st.forecastGrowthApproved === null ? '—' : (st.forecastGrowthApproved * 100).toFixed(1) + '%', 'أقل من (الخام، السقف)'],
    ['النمو المرجّح', st.weightedGrowth === null ? '—' : (st.weightedGrowth * 100).toFixed(1) + '%', st.histWeightUsed !== null && st.forecastWeightUsed !== null ? `المرجّح 0.7×التاريخي + 0.3×التوقع (من الإعدادات)` : 'يُستخدم المتاح وحده'],
  ] : [];

  return (
    <div className="space-y-3">
      <Card title="طريقة تحديد المرحلة">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <span className="label">الطريقة</span>
            <select className="select" value={c.stageMethod} onChange={(e) => patch({ stageMethod: e.target.value })} disabled={!canWrite}>
              <option>آلي من النمو</option>
              <option>يدوي</option>
            </select>
          </div>
          {c.stageMethod === 'يدوي' && (
            <div>
              <span className="label">المرحلة اليدوية (اختيارية)</span>
              <select className="select" value={c.stageManual ?? ''} onChange={(e) => patch({ stageManual: e.target.value || null })} disabled={!canWrite}>
                <option value="">— اختر —</option>
                <option>ناشئة</option><option>نمو</option><option>ناضجة</option>
              </select>
            </div>
          )}
          <div className="text-sm text-slate-500">
            عند غياب بيانات النمو تُستخدم اليدوية وإلا «نمو». قصر التاريخ (أقل من سنتين) ⇒ ناشئة مباشرة (قابل للإيقاف من الإعدادات).
          </div>
        </div>
      </Card>

      {!output && <NoOutput hint="شغّل المحرك لعرض خطوات النمو والمرحلة الناتجة" />}
      {st && (
        <Card title="خطوات النمو (القسم 3.1)">
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>الخطوة</th><th>القيمة</th><th>الملاحظة</th></tr></thead>
              <tbody>
                {steps.map(([a, b, c2]) => (
                  <tr key={a as string}><td className="font-semibold">{a}</td><td className="num font-bold text-brand-700">{b}</td><td className="text-slate-500 text-xs">{c2}</td></tr>
                ))}
                <tr className="bg-brand-50">
                  <td className="font-extrabold">المرحلة الناتجة</td>
                  <td><Badge color="blue" >{st.stage}</Badge></td>
                  <td className="text-xs">{st.basis}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex gap-2 text-xs">
            {st.shortHistoryTriggered && <Badge color="amber">قصر التاريخ مُفعّل</Badge>}
            {st.manualOverride && <Badge color="purple">تحوّل يدوي</Badge>}
            <Badge color="gray">الأوزان الناتجة: {Object.entries(output!.weights).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join(' · ')}</Badge>
          </div>
        </Card>
      )}
    </div>
  );
}
