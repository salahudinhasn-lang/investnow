'use client';

import { Badge, Card } from '@/components/ui';
import { NoOutput } from '../Workspace';
import type { Detail } from '../Workspace';
import type { EngineOutput } from '@/lib/engine/types';

const CATEGORY_LABEL: Record<string, { label: string; color: 'red' | 'amber' | 'purple' | 'green' | 'gray' }> = {
  NO_GO: { label: 'رفض مباشر (No-Go)', color: 'red' },
  HALT: { label: 'إيقاف نهائي — سقف الدرجة', color: 'red' },
  CARE: { label: 'عناية إضافية', color: 'amber' },
  COMMITTEE: { label: 'مراجعة لجنة الائتمان', color: 'purple' },
  CONDITIONAL: { label: 'قبول مشروط', color: 'green' },
  DEEPER: { label: 'تحليل أعمق', color: 'amber' },
};

export default function GatesTab({ output, detail, patch, canWrite, run }: {
  output: EngineOutput | null;
  detail: Detail;
  patch: (data: Record<string, unknown>) => Promise<void>;
  canWrite: boolean;
  run: () => Promise<void>;
}) {
  const app = detail.application;
  const flags = JSON.parse(app.nogoFlags || '{}') as Record<string, boolean>;

  const toggle = async (key: string, value: boolean) => {
    await patch({ nogoFlags: JSON.stringify({ ...flags, [key]: value }) });
    await run();
  };

  if (!output) return <NoOutput hint="شغّل المحرك لعرض البوابات الآلية واليدوية مع علامة «مستقلة/مشتقة»" />;

  const groups = ['NO_GO', 'HALT', 'COMMITTEE', 'DEEPER', 'CONDITIONAL'] as const;
  const fired = output.gates.filter((g) => g.triggered);

  return (
    <div className="space-y-3">
      <Card title={`البوابات المشتغلة (${fired.length})`}>
        {fired.length === 0 && <div className="text-sm text-emerald-700 font-semibold">لا بوابات مشتغلة</div>}
        <div className="space-y-1">
          {fired.map((g) => (
            <div key={g.key} className="flex items-center gap-2 text-sm border border-red-100 bg-red-50 rounded-lg px-3 py-1.5">
              <Badge color={CATEGORY_LABEL[g.category]?.color ?? 'gray'}>{CATEGORY_LABEL[g.category]?.label ?? g.category}</Badge>
              <span className="font-semibold flex-1">{g.title}</span>
              <Badge color={g.origin === 'آلي' ? 'blue' : 'amber'}>{g.origin}</Badge>
              <Badge color={g.kind === 'مستقلة' ? 'gray' : 'gray'}>{g.kind}</Badge>
              {g.sourceId && <span className="num text-xs text-slate-400">{g.sourceId}</span>}
            </div>
          ))}
        </div>
        <div className="text-xs text-slate-500 mt-2">
          «مستقلة» تُعدّ في مسار التصعيد؛ «مشتقة» تُعرض ولا تُعدّ. لا عدّ مزدوج للسبب نفسه.
        </div>
      </Card>

      {groups.map((cat) => {
        const list = output.gates.filter((g) => g.category === cat);
        if (list.length === 0) return null;
        return (
          <Card key={cat} title={CATEGORY_LABEL[cat].label}>
            <div className="scroll-x">
              <table className="tbl">
                <thead><tr><th>البوابة</th><th>النوع</th><th>الأصل</th><th>الحالة</th><th>المصدر</th></tr></thead>
                <tbody>
                  {list.map((g) => (
                    <tr key={g.key}>
                      <td className="font-semibold">{g.title}</td>
                      <td>{g.kind}</td>
                      <td>{g.origin}</td>
                      <td>
                        {g.category === 'NO_GO' && g.origin === 'يدوي' ? (
                          <button
                            className={`badge ${flags[g.key.replace('nogo_', '')] ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}
                            disabled={!canWrite}
                            onClick={() => toggle(g.key.replace('nogo_', ''), !flags[g.key.replace('nogo_', '')])}
                          >
                            {flags[g.key.replace('nogo_', '')] ? 'مشتغل — انقر للإلغاء' : 'سليم — انقر للتفعيل'}
                          </button>
                        ) : (
                          <Badge color={g.triggered ? 'red' : 'green'}>{g.triggered ? 'مشتغل' : 'سليم'}</Badge>
                        )}
                      </td>
                      <td className="num text-xs text-slate-400">{g.sourceId ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
