'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, TopBar, useSession } from '@/components/ui';

interface Row { id: string; sector: string; indicatorKey: string; sectorValue: number; marketValue: number; note: string | null }

export default function SectorsPage() {
  const { session } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => fetch('/api/sectors').then((r) => r.json()).then((j) => { setRows(j.data?.rows ?? []); setSectors(j.data?.sectors ?? []); }), []);
  useEffect(() => { load(); }, [load]);

  const edit = async (row: Row, patch: Partial<Row>) => {
    const j = await fetch('/api/sectors', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sector: row.sector, indicatorKey: row.indicatorKey, sectorValue: patch.sectorValue ?? row.sectorValue, marketValue: patch.marketValue ?? row.marketValue, note: row.note ?? undefined }),
    });
    const r = await j.json();
    setMsg(r.ok ? 'حُفظ — المعامل يُطبَّق فورًا في التشغيل التالي' : r.error);
    load();
  };

  const shown = rows.filter((r) => !filter || r.sector === filter);

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-3">
        <h1 className="text-xl font-extrabold text-slate-700">المراجع القطاعية وجداول الدرجات</h1>
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          المرجع الكمّي أولي من Damodaran للأسواق الناشئة <b>للاختبار فقط وليس خليجيًا</b> — المعامل = مؤشر القطاع ÷ مؤشر السوق مقيّدًا بين 0.5 و2،
          ويُطبَّق على: الهوامش، المصاريف، التدفق، أيام التحصيل والسداد والمخزون، ودورة التحويل. يحتاج معايرة بمحفظة فعلية.
        </div>
        <div className="flex gap-2">
          <select className="select !w-64" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">كل القطاعات ({sectors.length - 1})</option>
            {sectors.filter((s) => s !== 'عام').map((s) => <option key={s}>{s}</option>)}
          </select>
          {msg && <span className="text-sm text-brand-700 font-semibold self-center">{msg}</span>}
        </div>
        <Card title={`الصفوف (${shown.length})`}>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>القطاع</th><th>المؤشر</th><th>قيمة القطاع</th><th>قيمة السوق</th><th>المعامل (مقيَّد)</th></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const raw = r.marketValue !== 0 ? r.sectorValue / r.marketValue : 1;
                  const coef = Math.min(2, Math.max(0.5, raw));
                  return (
                    <tr key={r.id}>
                      <td className="font-semibold">{r.sector}</td>
                      <td className="num" dir="ltr">{r.indicatorKey}</td>
                      <td>
                        <input className="input !w-28 !py-1 num text-left" dir="ltr" type="number" defaultValue={r.sectorValue}
                          onBlur={(e) => Number(e.target.value) !== r.sectorValue && edit(r, { sectorValue: Number(e.target.value) })} />
                      </td>
                      <td className="num" dir="ltr">{r.marketValue}</td>
                      <td><b className={`num ${coef !== raw ? 'text-amber-600' : ''}`}>{coef.toFixed(3)}</b>{coef !== raw && <span className="text-[10px] text-amber-600"> (مقيَّد من {raw.toFixed(3)})</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="text-xs text-slate-500">جداول الدرجات (1–9 للاتجاهين) محمّلة في قاعدة البيانات وتُقرأ في المحرك من وضع «مواءمة السياسة» الافتراضي — التبديل إلى «الأصل» من حزمة السياسة (variantName).</div>
      </main>
    </>
  );
}
