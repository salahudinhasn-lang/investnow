'use client';

import { Badge, Card } from '@/components/ui';
import type { Detail } from '../Workspace';
import type { EngineOutput } from '@/lib/engine/types';

const STATUS_COLORS: Record<string, 'green' | 'amber' | 'red' | 'gray'> = {
  'مستلم': 'green', 'جزئي': 'amber', 'مفقود': 'red', 'غير منطبق': 'gray',
};

export default function DocumentsTab({ detail, output, canWrite, onChanged }: {
  detail: Detail;
  output: EngineOutput | null;
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const app = detail.application;
  const docState = (name: string) => app.documents.find((d) => d.name)?.status ?? 'مفقود';

  const save = async (name: string, status: string) => {
    const j = await fetch(`/api/applications/${app.id}/documents`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, status }),
    });
    const r = await j.json();
    if (r.ok) await onChanged();
    else alert(r.error ?? 'فشل الحفظ');
  };

  const saveAging = async (kind: string, data: Record<string, unknown>) => {
    const j = await fetch(`/api/applications/${app.id}/agings`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, ...data }),
    });
    const r = await j.json();
    if (r.ok) await onChanged();
    else alert(r.error ?? 'فشل الحفظ');
  };

  const AGING_FIELDS = ['مدينة', 'دائنة', 'مخزون'] as const;

  return (
    <div className="space-y-3">
      {output && (
        <Card title="طلب الأعمار المشروط (القسم 7.1)">
          <div className="grid md:grid-cols-3 gap-3">
            {output.agingRequests.map((a) => {
              const row = app.agings.find((x) => x.kind === a.kind);
              return (
                <div key={a.kind} className="card p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold">أعمار {a.kind}</span>
                    <Badge color={a.triggered ? (a.closed ? 'green' : 'red') : 'gray'}>
                      {a.triggered ? (a.closed ? 'مغلق' : 'مطلوب — غير مكتمل') : 'لا يُطلب'}
                    </Badge>
                  </div>
                  {a.triggerReasons.length > 0 ? (
                    <ul className="text-xs text-slate-500 list-disc ps-4 mb-2 space-y-0.5">
                      {a.triggerReasons.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  ) : <div className="text-xs text-slate-400 mb-2">لا محفزات</div>}
                  {a.triggered && (
                    <div className="grid gap-2 text-sm">
                      <select className="select !py-1" value={row?.status ?? 'مطلوب'} disabled={!canWrite}
                        onChange={(e) => saveAging(a.kind, { status: e.target.value, requested: true })}>
                        <option>مطلوب</option><option>مستلم</option><option>مغلق</option><option>معفى</option>
                      </select>
                      {(row?.status === 'مغلق' || row?.status === 'معفى') && (
                        <>
                          <input className="input !py-1" placeholder="مرجع الملف" defaultValue={row?.reportRef ?? ''} disabled={!canWrite}
                            onBlur={(e) => saveAging(a.kind, { reportRef: e.target.value })} />
                          <select className="select !py-1" value={row?.qualityResult ?? ''} disabled={!canWrite}
                            onChange={(e) => saveAging(a.kind, { qualityResult: e.target.value })}>
                            <option value="">نتيجة جودة الرصيد…</option>
                            <option>سليم</option><option>مخصص</option><option>تعارض</option><option>نزاع</option>
                          </select>
                          <input className="input !py-1" placeholder="مسؤول المراجعة" defaultValue={row?.reviewer ?? ''} disabled={!canWrite}
                            onBlur={(e) => saveAging(a.kind, { reviewer: e.target.value })} />
                          {row?.status === 'معفى' && (
                            <input className="input !py-1" placeholder="مبرر الإعفاء واعتماده" defaultValue={row?.waiverReason ?? ''} disabled={!canWrite}
                              onBlur={(e) => saveAging(a.kind, { waiverReason: e.target.value })} />
                          )}
                          <div className="text-[11px] text-slate-400">الإغلاق يتطلب: تقرير متحقق + مرجع ملف + اعتماد المطابقة + نتيجة الجودة + المسؤول + التاريخ (أو مبرر إعفاء معتمد).</div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            مؤشرات أيام الذمم والمخزون ودورة النقد لا تُحتسب «متحققة» إلا بإغلاق الطلب. عدم الطلب لا يُعد مستندًا ناقصًا.
          </div>
        </Card>
      )}

      <Card title={`وسائل التحقق والمستندات (${detail.docDefs.length})`}>
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr>
              <th>المستند / وسيلة التحقق</th><th>مرتبط بـ</th><th>الحالة</th>
            </tr></thead>
            <tbody>
              {detail.docDefs.map((d) => {
                const links = JSON.parse(d.linksJson) as { kind: string; id: number }[];
                const label = links.map((l) => (l.kind === 'q' ? 'س:' : l.kind === 'h' ? 'مؤشر تاريخي:' : 'مؤشر متوقع:') + l.id).slice(0, 8).join('، ') + (links.length > 8 ? '…' : '');
                const st = docState(d.name);
                return (
                  <tr key={d.name}>
                    <td className="font-semibold whitespace-nowrap">{d.name}</td>
                    <td className="text-xs text-slate-500">{label}</td>
                    <td>
                      <select className="select !py-1" value={st} disabled={!canWrite} onChange={(e) => save(d.name, e.target.value)}>
                        <option>مستلم</option><option>جزئي</option><option>مفقود</option><option>غير منطبق</option>
                      </select>
                      <span className="ms-2"><Badge color={STATUS_COLORS[st] ?? 'gray'}>{st}</Badge></span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="text-xs text-slate-500 mt-2">
          ربط المستندات بالتحقق [معتمد]: مستند مفقود ⇒ البنود المرتبطة «غير متحقق»؛ مستند جزئي ⇒ «جزئي» إن كانت «متحقق».
          المستند الأول المرتبط بالبند هو أساس التحقق (وضع قابل للتغيير في الإعدادات).
        </div>
      </Card>
    </div>
  );
}
