'use client';

import { useMemo, useState } from 'react';
import { Badge, Card, Num, Pct } from '@/components/ui';
import { NoOutput } from '../Workspace';
import type { Detail } from '../Workspace';
import type { EngineOutput } from '@/lib/engine/types';

const FIELDS: [string, string][] = [
  ['rev', 'الإيرادات'], ['cogs', 'تكلفة المبيعات'], ['sga', 'مصاريف البيع والإدارة'],
  ['da', 'الإهلاك'], ['other', 'أخرى'], ['int', 'الفوائد'], ['tax', 'الزكاة/الضريبة'],
  ['cash', 'النقد'], ['sti', 'استثمارات قصيرة'], ['ar', 'الذمم المدينة'], ['inv', 'المخزون'],
  ['oca', 'أصول متداولة أخرى'], ['nfa', 'أصول ثابتة'], ['onca', 'أصول غير متداولة أخرى'],
  ['ap', 'الذمم الدائنة'], ['std', 'دين قصير الأجل'], ['cltd', 'جزء متداول من الدين طويل الأجل'],
  ['ocl', 'خصوم متداولة أخرى'], ['ltd', 'دين طويل الأجل'], ['oncl', 'خصوم غير متداولة أخرى'],
  ['cap', 'رأس المال'], ['re', 'الأرباح المحتفظ بها'],
  ['cfo', 'التدفق التشغيلي'], ['capex', 'النفقات الرأسمالية'], ['prin', 'الأقساط المدفوعة'],
  ['div', 'التوزيعات'], ['neweq', 'زيادة حقوق ملكية'], ['newdebt', 'دين جديد'],
];

type Row = { kind: string; year: number; label: string; sourceType: string; fields: Record<string, number | null> };

export default function FinancialTab({ detail, output, canWrite, onChanged }: {
  detail: Detail; output: EngineOutput | null; canWrite: boolean; onChanged: () => Promise<void>;
}) {
  const app = detail.application;
  const [rows, setRows] = useState<Row[]>(() => {
    const init: Row[] = app.statements.map((s) => ({
      kind: s.kind, year: s.year, label: s.label, sourceType: s.sourceType,
      fields: JSON.parse(s.fields) as Record<string, number | null>,
    }));
    if (init.length === 0) {
      for (const y of [2023, 2024, 2025]) init.push({ kind: 'تاريخية', year: y, label: '', sourceType: 'مدققة', fields: {} });
      for (const y of [2026, 2027, 2028]) init.push({ kind: 'توقعات', year: y, label: '', sourceType: 'توقعات الشركة', fields: {} });
    }
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const hist = useMemo(() => rows.filter((r) => r.kind === 'تاريخية').sort((a, b) => a.year - b.year), [rows]);
  const fc = useMemo(() => rows.filter((r) => r.kind === 'توقعات').sort((a, b) => a.year - b.year), [rows]);

  const setCell = (idx: number, field: string, value: string) => {
    setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, fields: { ...r.fields, [field]: value === '' ? null : Number(value) } } : r)));
  };
  const setMeta = (idx: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  const balanceOf = (r: Row) => {
    const a = ['cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca'].reduce((s, f) => s + (r.fields[f] ?? 0), 0);
    const l = ['ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're'].reduce((s, f) => s + (r.fields[f] ?? 0), 0);
    return a - l;
  };
  const cashCheck = (list: Row[]) => {
    const out: Record<number, boolean> = {};
    for (let i = 1; i < list.length; i++) {
      const s = list[i], prev = list[i - 1];
      const implied = (s.fields.cfo ?? 0) - (s.fields.capex ?? 0) - (s.fields.prin ?? 0) + (s.fields.newdebt ?? 0) + (s.fields.neweq ?? 0) - (s.fields.div ?? 0);
      const actual = (s.fields.cash ?? 0) - (prev.fields.cash ?? 0);
      const rev = s.fields.rev ?? 0;
      out[s.year] = rev > 0 ? Math.abs(implied - actual) / rev <= 0.01 : true;
    }
    return out;
  };

  const save = async () => {
    setBusy(true); setMsg('');
    const j = await fetch(`/api/applications/${app.id}/statements`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ statements: rows }),
    });
    const r = await j.json();
    setBusy(false);
    if (r.ok) { setMsg('حُفظت القوائم وفحصت الميزانية فورًا'); await onChanged(); setTimeout(() => setMsg(''), 2500); }
    else setMsg(r.error ?? 'فشل الحفظ');
  };

  const upload = async (file: File, kind: string) => {
    setBusy(true); setMsg('');
    const fd = new FormData();
    fd.append('file', file); fd.append('kind', kind);
    const j = await fetch(`/api/applications/${app.id}/import`, { method: 'POST', body: fd });
    const r = await j.json();
    setBusy(false);
    if (r.ok) {
      setMsg(`استُوردت ${r.data.rows} سنة — فحص الميزانية: ${r.data.imported.every((x: { balanceDiff: number }) => Math.abs(x.balanceDiff) <= 10) ? 'متوازنة' : 'فروق: ' + r.data.imported.map((x: { year: number; balanceDiff: number }) => `${x.year}: ${x.balanceDiff}`).join('، ')}`);
      await onChanged();
      // إعادة تحميل الصفوف
      const d = await fetch(`/api/applications/${app.id}`).then((x) => x.json());
      if (d.ok) setRows(d.data.application.statements.map((s: { kind: string; year: number; label: string; sourceType: string; fields: string }) => ({ kind: s.kind, year: s.year, label: s.label, sourceType: s.sourceType, fields: JSON.parse(s.fields) })));
    } else setMsg(r.error ?? 'فشل الاستيراد');
  };

  const table = (list: Row[], base: number) => {
    const cashFlags = cashCheck(list);
    return (
      <div className="scroll-x">
        <table className="tbl">
          <thead><tr>
            <th>البند</th>
            {list.map((r, i) => (
              <th key={r.year}>
                <input className="input !w-20 !py-1 num" dir="ltr" value={r.year} onChange={(e) => setMeta(base + i, { year: Number(e.target.value) || 0 })} disabled={!canWrite} />
                <select className="select !py-1 !text-xs mt-1" value={r.sourceType} onChange={(e) => setMeta(base + i, { sourceType: e.target.value })} disabled={!canWrite}>
                  {list === hist ? <option>مدققة</option> : <option>توقعات الشركة</option>}
                  <option>غير مدققة</option>
                </select>
                {r.fields.rev ? <Badge color={Math.abs(balanceOf(r)) <= 10 ? 'green' : 'red'}>ميزانية {Math.abs(balanceOf(r)) <= 10 ? 'متوازنة' : 'فريق'}</Badge> : null}
                {i > 0 && <Badge color={cashFlags[r.year] === false ? 'amber' : 'green'}>نقد {cashFlags[r.year] === false ? '!' : '✓'}</Badge>}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {FIELDS.map(([f, label]) => (
              <tr key={f}>
                <td className="font-semibold whitespace-nowrap">{label}</td>
                {list.map((r, i) => (
                  <td key={f + r.year}>
                    <input
                      className="input !px-2 !py-1 num text-left !w-32"
                      dir="ltr"
                      type="number"
                      value={r.fields[f] ?? ''}
                      onChange={(e) => setCell(base + i, f, e.target.value)}
                      disabled={!canWrite}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <button className="btn-primary" onClick={save} disabled={busy || !canWrite}>{busy ? 'جارٍ الحفظ…' : 'حفظ وفحص فوري'}</button>
        <label className="btn-ghost cursor-pointer">
          استيراد Excel (تاريخية)
          <input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'تاريخية')} disabled={!canWrite} />
        </label>
        <label className="btn-ghost cursor-pointer">
          استيراد Excel (توقعات)
          <input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'توقعات')} disabled={!canWrite} />
        </label>
        {msg && <span className="text-sm font-semibold text-brand-700">{msg}</span>}
      </div>

      <Card title="القوائم التاريخية">
        {table(hist, 0)}
      </Card>
      <Card title="التوقعات (حتى 5 سنوات)">
        {table(fc, hist.length)}
      </Card>

      {output && (
        <Card title="المؤشرات المالية الـ19 (تاريخي + متوقع)">
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>المؤشر</th><th>الوزن</th><th>الأساس التاريخي</th><th>الخام</th><th>التذبذب</th><th>النهائي</th><th>التحقق</th><th>الأساس المتوقع</th><th>الخام</th><th>المعدل</th><th>النهائي</th></tr></thead>
              <tbody>
                {output.histScores.map((s) => {
                  const f = output.forecastScores.find((x) => x.key === s.key);
                  return (
                    <tr key={s.key}>
                      <td className="font-semibold whitespace-nowrap">{s.name}</td>
                      <td><Pct value={s.weight} /></td>
                      <td><Num value={s.baseline} /></td>
                      <td><Num value={s.rawGrade} digits={0} /></td>
                      <td><Pct value={s.volatility} /></td>
                      <td className="font-bold"><Num value={s.finalGrade} digits={0} /></td>
                      <td><Badge color={s.verification === 1 ? 'green' : s.verification > 0 ? 'amber' : 'red'}>{s.verification}</Badge></td>
                      <td><Num value={f?.baseline ?? null} /></td>
                      <td><Num value={f?.rawGrade ?? null} digits={0} /></td>
                      <td><Num value={f?.adjustedGrade ?? null} /></td>
                      <td className="font-bold"><Num value={f?.finalGrade ?? null} digits={0} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {!output && <NoOutput hint="شغّل المحرك لعرض المؤشرات الـ19 بدرجاتها وتذبذبها" />}
    </div>
  );
}
