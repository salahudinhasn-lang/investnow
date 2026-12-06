'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge, Card, Num, TopBar, useSession, StatBox } from '@/components/ui';

interface AppRow {
  id: string; code: string; company: string; sector: string; type: string;
  amount: number | null; tenorMonths: number | null; status: string;
  lastDecision: { level: string; score: number | null; label: string } | null;
}

export default function DashboardPage() {
  const { session } = useSession();
  const [apps, setApps] = useState<AppRow[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', commercialRegister: '', sector: 'عام', type: 'تمويل دين', amount: '', tenorMonths: '', uses: '', stageMethod: 'آلي من النمو', stageManual: '' });
  const [sectors, setSectors] = useState<string[]>([]);
  const [vals, setVals] = useState<{ id: string; code: string; companyName: string; valueMid: number; createdAt: string }[]>([]);

  const load = () => fetch('/api/applications').then((r) => r.json()).then((j) => setApps(j.data ?? []));
  useEffect(() => {
    load();
    fetch('/api/sectors').then((r) => r.json()).then((j) => setSectors(j.data?.sectors ?? []));
    fetch('/api/valuation').then((r) => r.json()).then((j) => setVals(j.data ?? [])).catch(() => {});
  }, []);

  const create = async () => {
    setBusy(true);
    const res = await fetch('/api/applications', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        amount: form.amount ? Number(form.amount) : null,
        tenorMonths: form.tenorMonths ? Number(form.tenorMonths) : null,
        stageManual: form.stageMethod === 'يدوي' && form.stageManual ? form.stageManual : null,
      }),
    });
    const j = await res.json();
    setBusy(false);
    if (j.ok) location.href = `/applications/${j.data.id}`;
  };

  const levelColor = (level: string) =>
    level.includes('قبول') && !level.includes('شروط') ? 'green' : level.includes('رفض') || level.includes('توقف') ? 'red' : level.includes('لجنة') ? 'purple' : 'amber';

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold text-slate-700">لوحة الطلبات</h1>
          <button className="btn-primary" onClick={() => setShowNew(!showNew)}>+ طلب جديد</button>
        </div>

        {showNew && (
          <Card title="إنشاء طلب جديد">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div><span className="label">اسم الشركة *</span><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><span className="label">السجل التجاري (10 أرقام) *</span><input className="input num" dir="ltr" value={form.commercialRegister} onChange={(e) => setForm({ ...form, commercialRegister: e.target.value })} /></div>
              <div><span className="label">القطاع *</span>
                <select className="select" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
                  {(sectors.length ? sectors : ['عام']).map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div><span className="label">نوع الطلب *</span>
                <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {['تمويل دين', 'استثمار', 'مختلط'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div><span className="label">المبلغ المطلوب</span><input className="input num" dir="ltr" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><span className="label">المدة (شهر)</span><input className="input num" dir="ltr" type="number" value={form.tenorMonths} onChange={(e) => setForm({ ...form, tenorMonths: e.target.value })} /></div>
              <div className="col-span-2"><span className="label">أوجه الاستخدام *</span><input className="input" value={form.uses} onChange={(e) => setForm({ ...form, uses: e.target.value })} /></div>
              <div><span className="label">طريقة تحديد المرحلة</span>
                <select className="select" value={form.stageMethod} onChange={(e) => setForm({ ...form, stageMethod: e.target.value })}>
                  <option>آلي من النمو</option><option>يدوي</option>
                </select>
              </div>
              {form.stageMethod === 'يدوي' && (
                <div><span className="label">المرحلة اليدوية</span>
                  <select className="select" value={form.stageManual} onChange={(e) => setForm({ ...form, stageManual: e.target.value })}>
                    <option value="">— اختر —</option><option>ناشئة</option><option>نمو</option><option>ناضجة</option>
                  </select>
                </div>
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <button className="btn-primary" onClick={create} disabled={busy || !form.name || !form.commercialRegister}>إنشاء</button>
              <button className="btn-ghost" onClick={() => setShowNew(false)}>إلغاء</button>
            </div>
          </Card>
        )}

        <Card title={`الطلبات (${apps.length})`}>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr>
                <th>الرمز</th><th>الشركة</th><th>القطاع</th><th>النوع</th><th>المبلغ</th><th>المدة</th>
                <th>الحالة</th><th>آخر قرار</th><th>الدرجة</th><th></th>
              </tr></thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.id}>
                    <td className="num font-bold text-brand-700">{a.code}</td>
                    <td className="font-semibold">{a.company}</td>
                    <td>{a.sector}</td>
                    <td>{a.type}</td>
                    <td><Num value={a.amount} digits={0} /></td>
                    <td><Num value={a.tenorMonths} digits={0} /></td>
                    <td><Badge color={a.status === 'محسوم' ? 'green' : a.status === 'قيد الإدخال' ? 'amber' : 'gray'}>{a.status}</Badge></td>
                    <td>{a.lastDecision ? <Badge color={levelColor(a.lastDecision.level)}>{a.lastDecision.level}</Badge> : <span className="text-slate-400">—</span>}</td>
                    <td>
                      {a.lastDecision?.score !== null && a.lastDecision?.score !== undefined
                        ? <span><Num value={a.lastDecision.score} /> {a.lastDecision.label === 'غير معتمدة' && <Badge color="red">غير معتمدة</Badge>}</span>
                        : '—'}
                    </td>
                    <td><Link className="btn-ghost !py-1" href={`/applications/${a.id}`}>فتح</Link></td>
                  </tr>
                ))}
                {apps.length === 0 && <tr><td colSpan={10} className="text-center text-slate-400 py-6">لا طلبات بعد — أنشئ طلبًا جديدًا أو ابدأ من أداة التقييم المالي</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatBox label="إجمالي الطلبات" value={apps.length} />
          <StatBox label="محسومة" value={apps.filter((a) => a.status === 'محسوم').length} color="green" />
          <StatBox label="قيد الإدخال" value={apps.filter((a) => a.status === 'قيد الإدخال').length} color="amber" />
          <StatBox label="مسودة" value={apps.filter((a) => a.status === 'مسودة').length} color="red" />
        </div>

        <Card title="أدوات أخرى">
          <div className="flex flex-wrap gap-3 text-sm">
            <Link href="/valuation" className="btn-ghost">أداة التقييم المالي</Link>
            <Link href="/valuation/methodology" className="btn-ghost">منهجية التقييم</Link>
            <Link href="/" className="btn-ghost">الصفحة الرئيسية</Link>
          </div>
        </Card>

        {vals.length > 0 && (
          <Card title={`تقييماتي المحفوظة (${vals.length})`}>
            <div className="scroll-x">
              <table className="tbl">
                <thead><tr><th>الرمز</th><th>الشركة</th><th>القيمة المتوسطة</th><th>تاريخ</th><th></th></tr></thead>
                <tbody>
                  {vals.map((v) => (
                    <tr key={v.id}>
                      <td className="num font-bold text-brand-700">{v.code}</td>
                      <td className="font-semibold">{v.companyName}</td>
                      <td><Num value={v.valueMid} digits={0} /> ر.س</td>
                      <td className="num text-slate-500">{new Date(v.createdAt).toLocaleDateString('ar-SA')}</td>
                      <td><Link className="btn-ghost !py-1" href={`/valuation/${v.id}`}>فتح</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </main>
    </>
  );
}
