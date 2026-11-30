'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Card, Num, TopBar, useSession } from '@/components/ui';

interface Scenario {
  id: string; name: string; overrides: string; baseline: string | null; lastResult: string | null;
  regression: boolean | null; lastRunAt: string | null; application?: { id: string; code: string } | null;
}

export default function ScenariosPage() {
  const { session } = useSession();
  const [list, setList] = useState<Scenario[]>([]);
  const [apps, setApps] = useState<{ id: string; code: string; company: string }[]>([]);
  const [form, setForm] = useState({ name: '', applicationId: '', inputJson: '{"histGrowthOverride": null}' });
  const [last, setLast] = useState<{ totalScore: number | null; level: string; regression: boolean | null; blockedBy?: string[] } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch('/api/scenarios').then((r) => r.json()).then((j) => setList(j.data ?? []));
    fetch('/api/applications').then((r) => r.json()).then((j) => setApps(j.data ?? []));
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (name: string, applicationId: string, inputJson: string, baseline?: { totalScore: number | null; level: string } | null) => {
    setBusy(true); setMsg('');
    let overrides;
    try { overrides = { input: JSON.parse(inputJson) }; } catch { setMsg('JSON غير صالح'); setBusy(false); return; }
    const j = await fetch('/api/scenarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, applicationId, overrides, baseline: baseline ?? null }),
    });
    const r = await j.json();
    setBusy(false);
    if (r.ok) {
      setLast({ totalScore: r.data.totalScore, level: r.data.level, regression: r.data.regression, blockedBy: r.data.blockedBy });
      setMsg(r.ok ? 'تم التشغيل' : r.error);
      load();
    } else setMsg(r.error ?? 'فشل');
  };

  const saveBaseline = async (sc: Scenario) => {
    const lr = sc.lastResult ? JSON.parse(sc.lastResult) : null;
    if (!lr) return;
    await fetch(`/api/scenarios/${sc.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseline: { totalScore: lr.totalScore, level: lr.level } }),
    });
    load();
  };

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-3">
        <h1 className="text-xl font-extrabold text-slate-700">اختبار السيناريوهات والانحدار</h1>
        <div className="text-xs text-slate-500">تشغيل سيناريو (تغيير مدخلات أو إعدادات) ومقارنة النتيجة بمرجع محفوظ وتنبيه عند الانحدار — فحص انحدار حي (قرار التحسين 12).</div>

        <Card title="سيناريو جديد">
          <div className="grid md:grid-cols-4 gap-3">
            <div><span className="label">اسم السيناريو</span><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><span className="label">الطلب الأساس</span>
              <select className="select" value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })}>
                <option value="">— اختر —</option>
                {apps.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.company}</option>)}
              </select>
            </div>
            <div className="md:col-span-2"><span className="label">تجاوزات المدخلات (JSON لمفاتيح الشركة/الطلب)</span>
              <input className="input num" dir="ltr" value={form.inputJson} onChange={(e) => setForm({ ...form, inputJson: e.target.value })} />
              <div className="text-[10px] text-slate-400 mt-1">أمثلة: <span dir="ltr">{'{"sector": "المقاولات والإنشاءات"}'}</span> أو <span dir="ltr">{'{"defaultProbability": 0.4}'}</span></div>
            </div>
          </div>
          <button className="btn-primary mt-2" disabled={busy || !form.name || !form.applicationId} onClick={() => run(form.name, form.applicationId, form.inputJson)}>
            {busy ? 'جارٍ التشغيل…' : 'تشغيل وحفظ'}
          </button>
          {last && (
            <div className={`mt-2 text-sm rounded-lg p-2 border ${last.regression ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}>
              النتيجة: درجة <b className="num">{last.totalScore?.toFixed(3) ?? '—'}</b> · التوصية «{last.level}» ·
              {last.regression === true && <b className="text-red-700"> ⚠ انحدار عن المرجع المحفوظ!</b>}
              {last.regression === false && <span className="text-emerald-700"> مطابق للمرجع ✓</span>}
              {last.regression === null && <span className="text-slate-500"> (لا مرجع محفوظ)</span>}
              {last.blockedBy?.length ? <div className="text-xs text-amber-700">منع القرار: {last.blockedBy.join(' | ')}</div> : null}
            </div>
          )}
          {msg && <div className="text-sm text-brand-700 mt-1">{msg}</div>}
        </Card>

        <Card title={`السيناريوهات المحفوظة (${list.length})`}>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>الاسم</th><th>الطلب</th><th>المرجع</th><th>آخر نتيجة</th><th>الانحدار</th><th></th></tr></thead>
              <tbody>
                {list.map((s) => {
                  const bl = s.baseline ? JSON.parse(s.baseline) : null;
                  const lr = s.lastResult ? JSON.parse(s.lastResult) : null;
                  return (
                    <tr key={s.id}>
                      <td className="font-semibold">{s.name}</td>
                      <td className="num">{s.application?.code ?? '—'}</td>
                      <td>{bl ? <span className="num">{bl.totalScore?.toFixed(3)} / {bl.level}</span> : '—'}</td>
                      <td>{lr ? <span className="num">{lr.totalScore?.toFixed(3)} / {lr.level}</span> : '—'}</td>
                      <td>{s.regression === null ? '—' : s.regression ? <Badge color="red">انحدار ⚠</Badge> : <Badge color="green">سليم ✓</Badge>}</td>
                      <td>
                        <button className="btn-ghost !py-1" onClick={() => saveBaseline(s)}>حفظ كمرجع</button>
                        <button className="btn-ghost !py-1 ms-1" disabled={!s.application} onClick={() => run(s.name + ' (إعادة)', s.application?.id ?? '', s.overrides.startsWith('{"input"') ? JSON.stringify(JSON.parse(s.overrides).input) : s.overrides, bl)}>إعادة تشغيل</button>
                      </td>
                    </tr>
                  );
                })}
                {list.length === 0 && <tr><td colSpan={6} className="text-center text-slate-400 py-4">لا سيناريوهات محفوظة</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </>
  );
}
