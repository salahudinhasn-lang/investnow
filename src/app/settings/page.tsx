'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Card, TopBar, useSession } from '@/components/ui';

interface Version { id: string; version: number; status: string; notes: string | null; approvedBy: string | null; approvedAt: string | null; settingsJson: string }

export default function SettingsPage() {
  const { session } = useSession();
  const [versions, setVersions] = useState<Version[]>([]);
  const [pending, setPending] = useState<{ improvements: { no: number; decision: string; chosen: string; reason: string }[]; pending: { key: string; title: string; note: string; status: string }[] } | null>(null);
  const [selected, setSelected] = useState<Version | null>(null);
  const [draft, setDraft] = useState('');
  const [msg, setMsg] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const [diff, setDiff] = useState<{ path: string; a: unknown; b: unknown }[] | null>(null);
  const [whatifApp, setWhatifApp] = useState('');
  const [whatifOut, setWhatifOut] = useState<{ totalScore: number | null; level: string } | null>(null);
  const [apps, setApps] = useState<{ id: string; code: string; company: string }[]>([]);

  const load = useCallback(() => {
    fetch('/api/policy').then((r) => r.json()).then((j) => {
      setVersions(j.data?.versions ?? []);
      setPending(j.data?.pending ?? null);
      const first = (j.data?.versions ?? []).find((v: Version) => v.status !== 'معلّق');
      if (first) { setSelected(first); setDraft(first.settingsJson); }
    });
    fetch('/api/applications').then((r) => r.json()).then((j) => setApps(j.data ?? []));
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!selected) return;
    try { JSON.parse(draft); } catch { setMsg('JSON غير صالح'); return; }
    const j = await fetch(`/api/policy/${selected.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settingsJson: draft }),
    });
    const r = await j.json();
    setMsg(r.ok ? 'حُفظت الإعدادات وسجّل التدقيق' : r.error);
    load();
  };

  const approve = async (status: string) => {
    if (!selected) return;
    const j = await fetch(`/api/policy/${selected.id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    });
    const r = await j.json();
    setMsg(r.ok ? `تم تغيير الحالة إلى «${status}» — اعتماد مسجّل بالاسم والتاريخ` : r.error);
    load();
  };

  const newVersion = async () => {
    const j = await fetch('/api/policy', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseVersionId: selected?.id, notes: 'نسخة مقترحة من ' + (selected?.version ?? '') }),
    });
    const r = await j.json();
    if (r.ok) { load(); setMsg('أُنشئت نسخة مقترحة جديدة'); }
  };

  const compare = async () => {
    const j = await fetch(`/api/policy/compare?a=${compareA}&b=${compareB}`);
    const r = await j.json();
    setDiff(r.ok ? r.data.diffs : null);
    if (!r.ok) setMsg(r.error);
  };

  const whatif = async () => {
    if (!selected || !whatifApp) return;
    const j = await fetch(`/api/applications/${whatifApp}/whatif`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ policyJson: draft }),
    });
    const r = await j.json();
    setWhatifOut(r.ok ? { totalScore: r.data.totalScore, level: r.data.decision.level } : null);
    if (!r.ok) setMsg(r.error);
  };

  const statusColor = (s: string) => s === 'معتمد رسميًا' ? 'green' : s === 'معتمد مؤقتًا' ? 'amber' : s === 'معلّق' ? 'gray' : 'blue';

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-3">
        <h1 className="text-xl font-extrabold text-slate-700">الإعدادات والسياسة</h1>
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          كل الأوزان والحدود والمعاملات تُقرأ من هنا فقط (لا أرقام في الشيفرة). حالات النسخ: مقترح / معتمد مؤقتًا / معتمد رسميًا، مع من اعتمده ومتى.
          اعتماد عبد المجيد النهائي هو المرحلة 5 من المنهجية.
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <Card title="الإصدارات" className="md:col-span-1">
            <div className="space-y-1">
              {versions.filter((v) => v.status !== 'معلّق').map((v) => (
                <button key={v.id}
                  className={`w-full text-right px-3 py-2 rounded-lg border text-sm ${selected?.id === v.id ? 'border-brand-400 bg-brand-50' : 'border-slate-200 bg-white'}`}
                  onClick={() => { setSelected(v); setDraft(v.settingsJson); setDiff(null); setWhatifOut(null); }}>
                  <div className="flex items-center justify-between">
                    <span className="num font-bold">v{v.version}</span>
                    <Badge color={statusColor(v.status)}>{v.status}</Badge>
                  </div>
                  {v.approvedBy && <div className="text-[11px] text-slate-400">اعتمد: {v.approvedBy} {v.approvedAt ? new Date(v.approvedAt).toLocaleDateString('en-CA') : ''}</div>}
                </button>
              ))}
            </div>
            <button className="btn-ghost w-full mt-2" onClick={newVersion}>+ نسخة جديدة من المحدد</button>
          </Card>

          <Card title="تحرير الإعدادات (JSON لحزمة السياسة)" className="md:col-span-2">
            <textarea className="textarea num" dir="ltr" rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <div className="flex gap-2 mt-2 flex-wrap">
              <button className="btn-primary" onClick={save}>حفظ</button>
              <button className="btn-ghost" onClick={() => approve('مقترح')}>حالة: مقترح</button>
              <button className="btn-ghost" onClick={() => approve('معتمد مؤقتًا')}>اعتماد مؤقتًا</button>
              <button className="btn-ghost" onClick={() => approve('معتمد رسميًا')}>اعتماد رسميًا</button>
              <div className="ms-auto flex gap-2 items-end">
                <select className="select !w-40" value={whatifApp} onChange={(e) => setWhatifApp(e.target.value)}>
                  <option value="">ما-لو على طلب…</option>
                  {apps.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.company}</option>)}
                </select>
                <button className="btn-ghost" onClick={whatif} disabled={!whatifApp}>تشغيل ما-لو</button>
              </div>
            </div>
            {whatifOut && (
              <div className="mt-2 text-sm border border-brand-200 bg-brand-50 rounded-lg p-2">
                أثر النسخة فورًا على الطلب المحدد: الدرجة <b className="num">{whatifOut.totalScore?.toFixed(3) ?? '—'}</b> والتوصية «{whatifOut.level}» (بدون حفظ).
              </div>
            )}
            {msg && <div className="text-sm text-brand-700 font-semibold mt-1">{msg}</div>}
          </Card>
        </div>

        <Card title="مقارنة إصدارين">
          <div className="flex gap-2 items-end flex-wrap">
            <select className="select !w-56" value={compareA} onChange={(e) => setCompareA(e.target.value)}>
              <option value="">النسخة أ…</option>
              {versions.filter((v) => v.status !== 'معلّق').map((v) => <option key={v.id} value={v.id}>v{v.version} ({v.status})</option>)}
            </select>
            <select className="select !w-56" value={compareB} onChange={(e) => setCompareB(e.target.value)}>
              <option value="">النسخة ب…</option>
              {versions.filter((v) => v.status !== 'معلّق').map((v) => <option key={v.id} value={v.id}>v{v.version} ({v.status})</option>)}
            </select>
            <button className="btn-ghost" onClick={compare} disabled={!compareA || !compareB}>مقارنة</button>
          </div>
          {diff && (
            <div className="scroll-x mt-2">
              <table className="tbl">
                <thead><tr><th>المسار</th><th>النسخة أ</th><th>النسخة ب</th></tr></thead>
                <tbody>
                  {diff.map((d) => (
                    <tr key={d.path}>
                      <td className="num" dir="ltr">{d.path}</td>
                      <td className="num" dir="ltr">{JSON.stringify(d.a)}</td>
                      <td className="num" dir="ltr">{JSON.stringify(d.b)}</td>
                    </tr>
                  ))}
                  {diff.length === 0 && <tr><td colSpan={3} className="text-center text-slate-400">لا فروق</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {pending && (
          <div className="grid md:grid-cols-2 gap-3">
            <Card title="قرارات التحسين المنفّذة (21)">
              <div className="scroll-x max-h-56 overflow-y-auto">
                <table className="tbl">
                  <thead><tr><th>#</th><th>القرار</th><th>الخيار</th><th>السبب</th></tr></thead>
                  <tbody>{pending.improvements.map((r) => <tr key={r.no}><td className="num">{r.no}</td><td>{r.decision}</td><td>{r.chosen}</td><td className="text-xs text-slate-500">{r.reason}</td></tr>)}</tbody>
                </table>
              </div>
            </Card>
            <Card title="القرارات المعلّقة (القسم 13) — تُعرض ولا تُخفى">
              <table className="tbl">
                <thead><tr><th>القرار</th><th>الحالة</th><th>الملاحظة</th></tr></thead>
                <tbody>{pending.pending.map((r) => <tr key={r.key}><td className="font-semibold">{r.title}</td><td><Badge color="gray">{r.status}</Badge></td><td className="text-xs text-slate-500">{r.note}</td></tr>)}</tbody>
              </table>
            </Card>
          </div>
        )}
      </main>
    </>
  );
}
