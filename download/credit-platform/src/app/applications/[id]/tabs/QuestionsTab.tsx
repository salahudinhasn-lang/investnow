'use client';

import { useMemo, useState } from 'react';
import { Badge, Card } from '@/components/ui';
import { NoOutput } from '../Workspace';
import type { Detail } from '../Workspace';
import type { EngineOutput, Stage } from '@/lib/engine/types';

const SECTION_LABELS: Record<string, string> = {
  'الإدارة': 'الإدارة',
  'أداء الشركة': 'أداء الشركة',
  'التاريخ الائتماني': 'التاريخ الائتماني',
  'القانوني والنظامي': 'القانوني والنظامي',
};

export default function QuestionsTab({ detail, output, canWrite, onChanged }: {
  detail: Detail;
  output: EngineOutput | null;
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const app = detail.application;
  const [section, setSection] = useState('الإدارة');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  // حالة التفعيل لكل مرحلة للعرض: المستبعدة مطفأة بسببها
  const activeForStage = (stage: Stage, q: Detail['questions'][number]) => {
    const coeff = q.stageCoeffs;
    return coeff ? coeff[stage === 'ناشئة' ? 'nascent' : stage === 'ناضجة' ? 'mature' : 'growth'] : 1;
  };

  const rows = useMemo(() => detail.questions.filter((q) => q.section === section), [detail.questions, section]);
  const answerOf = (qid: number) => app.answers.find((a) => a.questionId === qid);
  const activationOf = output ? (qid: number) => output.activation.find((r) => r.questionId === qid) : () => undefined;

  const save = async (qid: number, data: Record<string, unknown>) => {
    setBusyId(qid);
    const j = await fetch(`/api/applications/${app.id}/answers`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: qid, ...data }),
    });
    const r = await j.json();
    setBusyId(null);
    if (r.ok) await onChanged();
    else alert(r.error ?? 'فشل الحفظ');
  };

  const importanceBadge = (weight: number) => {
    const imp = weight >= 0.08 ? 'H' : weight >= 0.04 ? 'M' : weight > 0 ? 'L' : '—';
    return <Badge color={imp === 'H' ? 'red' : imp === 'M' ? 'amber' : 'gray'}>{imp}</Badge>;
  };

  return (
    <div className="space-y-3">
      <Card title="الأسئلة النوعية (64 بندًا / 395 خيارًا)">
        <div className="flex flex-wrap gap-2 items-center text-sm">
          <span className="text-slate-500 font-semibold">عرض تفعيل المرحلة:</span>
          {(['ناشئة', 'نمو', 'ناضجة'] as Stage[]).map((s) => {
            const excluded = detail.questions.filter((q) => q.weight > 0 && activeForStage(s, q) === 0);
            return <Badge key={s} color="blue">{s}: {64 - excluded.length} فعّال{excluded.length ? ` — مستبعد: ${excluded.map((q) => q.id).join('، ')}` : ''}</Badge>;
          })}
          <span className="text-xs text-slate-400">التبرير إلزامي لبنود H/M دون الدرجة 5</span>
        </div>
      </Card>

      <div className="flex gap-1 flex-wrap">
        {Object.keys(SECTION_LABELS).map((s) => (
          <button
            key={s}
            className={`px-3 py-1.5 text-sm font-bold rounded-lg ${section === s ? 'bg-brand-600 text-white' : 'bg-white border border-slate-300 text-slate-600'}`}
            onClick={() => setSection(s)}
          >
            {SECTION_LABELS[s]}
            <span className="num text-xs"> ({detail.questions.filter((q) => q.section === s && q.weight > 0).length})</span>
          </button>
        ))}
      </div>

      {!output && <NoOutput hint="شغّل المحرك لعرض الأوزان الفعالة والتغطية لكل بند — الإجابات تُحفظ مباشرة" />}

      <div className="space-y-2">
        {rows.map((q) => {
          const a = answerOf(q.id);
          const act = activationOf(q.id);
          const exp = expanded === q.id;
          return (
            <Card key={q.id} className={q.weight === 0 ? 'opacity-70' : ''}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="num font-extrabold text-brand-700 w-8">{q.id}</span>
                <span className="font-semibold text-sm flex-1 min-w-60">{q.text}</span>
                {importanceBadge(q.weight)}
                <span className="num text-xs text-slate-500">وزن {output ? (act?.effWeight ? (act.effWeight * 100).toFixed(1) : '—') : (q.weight * 100).toFixed(1)}%</span>
                {q.care > 0 && <Badge color="amber">عناية ≤ {q.care}</Badge>}
                {q.stop > 0 && <Badge color="red">إيقاف ≤ {q.stop}</Badge>}
                {output && act && !act.active && q.weight > 0 && <Badge color="gray">مستبعد (معامل المرحلة {act.activeCoeff})</Badge>}
                {a && <Badge color={a.verification === 'متحقق' ? 'green' : a.verification === 'جزئي' ? 'amber' : 'red'}>{a.verification}</Badge>}
                {act?.justificationMissing && <Badge color="red">تبرير ناقص</Badge>}
                <button className="btn-ghost !py-1" onClick={() => setExpanded(exp ? null : q.id)}>{exp ? 'إغلاق' : 'إجابة'}</button>
              </div>
              {exp && (
                <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
                  <div>
                    <span className="label">الخيارات ({(detail.questions.find((x) => x.id === q.id)?.options.length ?? 0)})</span>
                    <select
                      className="select"
                      value={a?.answer ?? ''}
                      disabled={!canWrite || busyId === q.id}
                      onChange={(e) => save(q.id, { answer: e.target.value || null, verification: a?.verification ?? 'متحقق' })}
                    >
                      <option value="">— اختر —</option>
                      {(detail.questions.find((x) => x.id === q.id)?.options ?? []).map((o) => (
                        <option key={o.label} value={o.label}>{o.label} (درجة {o.grade})</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid md:grid-cols-3 gap-3">
                    <div>
                      <span className="label">حالة التحقق</span>
                      <select className="select" value={a?.verification ?? 'غير متحقق'} disabled={!canWrite || busyId === q.id}
                        onChange={(e) => save(q.id, { verification: e.target.value })}>
                        <option>متحقق</option><option>جزئي</option><option>غير متحقق</option>
                      </select>
                    </div>
                    <div>
                      <span className="label">المنطبقية</span>
                      <select className="select" value={a?.applicable === false ? 'غير منطبق' : 'منطبق'} disabled={!canWrite || busyId === q.id}
                        onChange={(e) => save(q.id, { applicable: e.target.value === 'منطبق' })}>
                        <option>منطبق</option><option>غير منطبق</option>
                      </select>
                    </div>
                    <div>
                      <span className="label">وسيلة التحقق / المستند</span>
                      <select className="select" value={a?.documentName ?? ''} disabled={!canWrite || busyId === q.id}
                        onChange={(e) => save(q.id, { documentName: e.target.value || null })}>
                        <option value="">— —</option>
                        {detail.docDefs.map((d) => <option key={d.name}>{d.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <span className="label">
                      التبرير {q.weight >= 0.04 && <Badge color="amber">إلزامي عند H/M دون درجة 5</Badge>}
                    </span>
                    <textarea
                      className="textarea"
                      rows={2}
                      defaultValue={a?.justification ?? ''}
                      disabled={!canWrite || busyId === q.id}
                      onBlur={(e) => save(q.id, { justification: e.target.value || null })}
                    />
                  </div>
                  <div className="text-xs text-slate-400">وسيلة التحقق المرجعية: {detail.questions.find((x) => x.id === q.id)?.evidence}</div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
