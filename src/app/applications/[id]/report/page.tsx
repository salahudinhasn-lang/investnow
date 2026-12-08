import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { SUPERVISORY_ROLES } from '@/lib/authz';
import { buildEngineInput } from '@/lib/mapping';
import { runEngine } from '@/lib/engine/engine';
import { buildSelfReview } from '@/lib/engine/self-review';
import { balanceDiff } from '@/lib/engine/indicators';
import { PrintButton } from '@/components/valuation/PrintButton';
import type { Statement } from '@/lib/engine/types';

export const dynamic = 'force-dynamic';

const fmt = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v);
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)}%`);

function totals(s: Statement) {
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  const assets = n(s.cash) + n(s.sti) + n(s.ar) + n(s.inv) + n(s.oca) + n(s.nfa) + n(s.onca);
  const liab = n(s.ap) + n(s.std) + n(s.cltd) + n(s.ocl) + n(s.ltd) + n(s.oncl);
  const equity = n(s.cap) + n(s.re);
  return { assets, liab, equity };
}

export default async function DecisionReportPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const { id } = await params;
  if (!session) redirect(`/login?next=/applications/${id}/report`);

  const app = await prisma.application.findUnique({
    where: { id },
    include: { company: true, statements: { orderBy: [{ kind: 'asc' }, { year: 'asc' }] } },
  });
  if (!app) {
    return <main className="p-10 text-center font-bold">الطلب غير موجود</main>;
  }
  if (app.ownerId !== session.uid && !SUPERVISORY_ROLES.includes(session.role)) {
    return <main className="p-10 text-center font-bold">لا تملك صلاحية هذا التقرير</main>;
  }

  const input = await buildEngineInput(id);
  const out = input ? runEngine(input) : null;
  if (!out) {
    return (
      <main className="p-10 text-center">
        <h1 className="font-extrabold text-slate-700">لا يمكن بناء التقرير: بيانات الطلب ناقصة</h1>
        <Link href={`/applications/${id}`} className="btn-primary mt-4 inline-flex">العودة لمساحة العمل</Link>
      </main>
    );
  }

  const review = buildSelfReview(out);
  const valuation = await prisma.valuation.findFirst({
    where: { companyName: { equals: app.company.name, mode: 'insensitive' } },
    orderBy: { createdAt: 'desc' },
  });
  const v = valuation ? JSON.parse(valuation.resultsJson) : null;
  const d = out.decision;
  const stmtRows = app.statements.map((s) => {
    const parsed = JSON.parse(s.fields) as Statement;
    const st = { ...parsed, year: s.year, kind: s.kind } as Statement;
    const t = totals(st);
    return { year: s.year, kind: s.kind, label: s.label, ...t, diff: balanceDiff(st), balanced: Math.abs(balanceDiff(st)) <= 10 };
  });
  const unbalanced = stmtRows.filter((r) => !r.balanced);

  return (
    <div className="min-h-screen bg-white text-slate-800">
      <header className="border-b border-slate-200 print:hidden">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/applications" className="font-extrabold text-brand-700">InvestNow</Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">تقرير القرار</span>
          <div className="ms-auto flex gap-2">
            <Link href={`/applications/${id}`} className="btn-ghost">مساحة العمل</Link>
            <a href={`/api/applications/${id}/report?format=xlsx`} className="btn-ghost">تصدير Excel</a>
            <PrintButton />
          </div>
        </div>
      </header>

      <main className="report-sheet max-w-5xl mx-auto px-4 py-8 space-y-6">
        <section className="print-keep flex items-start justify-between gap-4 border-b pb-4">
          <div>
            <h1 className="text-2xl font-extrabold">تقرير قرار التمويل الجماعي — {app.company.name}</h1>
            <p className="text-sm text-slate-500 mt-1">
              رمز الطلب <span className="num font-bold">{app.code}</span> · النوع {app.type} · تاريخ التقرير {new Date().toLocaleDateString('en-CA')}
            </p>
            <p className="text-xs text-slate-400 mt-1">أُصدر آليًا من محرك InvestNow {out.engineVersion} — يُراجع بشريًا قبل النشر للمستثمرين.</p>
          </div>
          <div className={`rounded-xl px-4 py-3 text-center ${d.level.startsWith('قبول') ? 'bg-emerald-50 text-emerald-700' : d.level.includes('رفض') || d.level === 'توقف' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
            <div className="text-xs font-semibold">التوصية</div>
            <div className="font-extrabold text-lg">{d.level}</div>
            <div className="text-xs">الدرجة {out.totalScore === null ? '—' : out.totalScore.toFixed(2)} / 9 · {d.scoreLabel}</div>
          </div>
        </section>

        <section className="grid md:grid-cols-4 gap-3 text-center">
          {[
            ['حالة المراجعة الذاتية', review.verdict],
            ['موانع', String(review.blockers)],
            ['ملاحظات', String(review.warnings)],
            ['سنوات غير متوازنة', String(unbalanced.length)],
          ].map(([l, v2]) => (
            <div key={l} className="border rounded-xl p-3">
              <div className="text-xs text-slate-500">{l}</div>
              <div className="font-extrabold">{v2}</div>
            </div>
          ))}
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">1) القرار وأسبابه</h2>
          {d.decisiveReason && (
            <div className="border border-brand-200 bg-brand-50 rounded-lg p-3 mb-2 text-sm">
              <b>السبب الحاسم:</b> {d.decisiveReason.title} — <b>الإجراء:</b> {d.decisiveReason.action}
            </div>
          )}
          <table className="tbl">
            <colgroup><col style={{ width: '5%' }} /><col style={{ width: '30%' }} /><col style={{ width: '22%' }} /><col style={{ width: '23%' }} /><col style={{ width: '20%' }} /></colgroup>
            <thead><tr><th>#</th><th>السبب</th><th>المصدر</th><th>الإجراء</th><th>الأثر</th></tr></thead>
            <tbody>
              {d.reasons.slice(0, 12).map((r, i) => (
                <tr key={r.key}>
                  <td className="num">{i + 1}</td>
                  <td className="font-semibold">{r.title}{r.detail && <div className="text-xs text-slate-400 font-normal">{r.detail}</div>}</td>
                  <td className="text-xs">{r.source} {r.sourceId}</td>
                  <td className="text-xs">{r.action}</td>
                  <td className="num">{r.impact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">2) درجة التمويل — المحاور</h2>
          <table className="tbl">
            <colgroup><col style={{ width: '22%' }} /><col style={{ width: '9%' }} /><col style={{ width: '11%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col style={{ width: '28%' }} /></colgroup>
            <thead><tr><th>المحور</th><th>الوزن</th><th>الدرجة /9</th><th>تغطية التحقق</th><th>تغطية البيانات</th><th>البنود</th></tr></thead>
            <tbody>
              {out.axes.map((a) => (
                <tr key={a.key}>
                  <td className="font-semibold">{a.name}</td>
                  <td className="num">{pct(a.weight)}</td>
                  <td className="num font-bold">{a.score === null ? '—' : a.score.toFixed(2)}</td>
                  <td className="num">{pct(a.verificationCoverage)}</td>
                  <td className="num">{pct(a.dataCoverage)}</td>
                  <td className="num">{a.scoredCount}/{a.itemsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">3) القوائم المالية (قبل التمويل)</h2>
          <table className="tbl">
            <colgroup><col style={{ width: '8%' }} /><col style={{ width: '12%' }} /><col style={{ width: '14%' }} /><col style={{ width: '14%' }} /><col style={{ width: '15%' }} /><col style={{ width: '12%' }} /><col style={{ width: '25%' }} /></colgroup>
            <thead><tr><th>السنة</th><th>النوع</th><th>الأصول</th><th>الخصوم</th><th>حقوق الملكية</th><th>الفرق</th><th>الحالة</th></tr></thead>
            <tbody>
              {stmtRows.map((r) => (
                <tr key={`${r.kind}-${r.year}`}>
                  <td className="num font-bold">{r.year}</td>
                  <td>{r.kind === 'hist' ? 'تاريخية' : 'متوقعة'}</td>
                  <td className="num">{fmt(r.assets)}</td>
                  <td className="num">{fmt(r.liab)}</td>
                  <td className="num">{fmt(r.equity)}</td>
                  <td className="num">{fmt(r.diff)}</td>
                  <td className={r.balanced ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>{r.balanced ? 'متوازنة' : 'غير متوازنة'}</td>
                </tr>
              ))}
              {stmtRows.length === 0 && <tr><td colSpan={7} className="text-center text-slate-400 py-4">لا قوائم محفوظة</td></tr>}
            </tbody>
          </table>
          {unbalanced.length > 0 && (
            <p className="mt-2 text-sm text-red-600 font-semibold">
              القوائم غير المتوازنة تمنع إصدار قرار: صحّح السنوات أعلاه ثم أعد تشغيل المحرك.
            </p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">4) التقييم المالي</h2>
          {v ? (
            <div className="grid md:grid-cols-3 gap-3">
              <div className="border rounded-xl p-3">
                <div className="text-xs text-slate-500">نطاق القيمة</div>
                <div className="font-extrabold text-sm">{fmt(v.valueLow)} – {fmt(v.valueHigh)} ر.س</div>
              </div>
              <div className="border rounded-xl p-3">
                <div className="text-xs text-slate-500">القيمة المتوسطة</div>
                <div className="font-extrabold text-sm">{fmt(v.valueMid)} ر.س</div>
              </div>
              <div className="border rounded-xl p-3">
                <div className="text-xs text-slate-500">حصة المستثمر</div>
                <div className="font-extrabold text-sm">{v.investorStakePct == null ? '—' : pct(v.investorStakePct)}</div>
              </div>
              <div className="md:col-span-3 text-xs text-slate-500">
                المرجع: {valuation?.code} — {new Date(valuation!.createdAt).toLocaleDateString('en-CA')} · منهجية 6 أساليب مع أوزان المرحلة.
                {' '}<Link className="text-brand-700 font-bold" href={`/valuation/${valuation!.id}`}>فتح التقييم</Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">لا يوجد تقييم مالي محفوظ لهذه الشركة — أنشئ تقييمًا من أداة التقييم ثم سيظهر هنا.</p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">5) المراجعة الذاتية للنظام</h2>
          <p className="text-sm mb-2">
            الحكم: <b className={review.verdict === 'ناجحة' ? 'text-emerald-700' : review.verdict === 'فاشلة' ? 'text-red-600' : 'text-amber-700'}>{review.verdict}</b>
            {' '}— ناجح {review.passed} · ملاحظات {review.warnings} · موانع {review.blockers}
          </p>
          <table className="tbl">
            <colgroup><col style={{ width: '18%' }} /><col style={{ width: '34%' }} /><col style={{ width: '12%' }} /><col style={{ width: '36%' }} /></colgroup>
            <thead><tr><th>المجموعة</th><th>الفحص</th><th>الحالة</th><th>التفصيل</th></tr></thead>
            <tbody>
              {review.items.map((i) => (
                <tr key={i.key}>
                  <td className="text-xs">{i.group}</td>
                  <td className="font-semibold">{i.name}</td>
                  <td className={i.status === 'ناجح' ? 'text-emerald-700 font-bold' : i.status === 'مانع' ? 'text-red-600 font-bold' : 'text-amber-700 font-bold'}>{i.status}</td>
                  <td className="text-xs text-slate-500">{i.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="text-lg font-extrabold mb-2">6) البوابات المشتغلة</h2>
          <table className="tbl">
            <colgroup><col style={{ width: '16%' }} /><col style={{ width: '14%' }} /><col style={{ width: '26%' }} /><col style={{ width: '44%' }} /></colgroup>
            <thead><tr><th>البوابة</th><th>الفئة</th><th>المصدر</th><th>الحالة</th></tr></thead>
            <tbody>
              {out.gates.filter((g) => g.triggered).map((g) => (
                <tr key={g.key}>
                  <td className="font-semibold">{g.title}</td>
                  <td className="text-xs">{g.category}</td>
                  <td className="text-xs">{g.origin}</td>
                  <td className="text-xs">{g.triggered ? 'مشتغلة' : '—'}</td>
                </tr>
              ))}
              {out.gates.filter((g) => g.triggered).length === 0 && <tr><td colSpan={4} className="text-center text-slate-400 py-4">لا بوابات مشتغلة</td></tr>}
            </tbody>
          </table>
        </section>

        <footer className="border-t pt-4 text-xs text-slate-500 space-y-1">
          <p>هذا التقرير آلي وفق سياسة المنصة المرجعية؛ القرار النهائي للجنة الائتمان/الاستثمار وليس بديلًا عن المراجعة البشرية أو تقرير تقييم معتمد.</p>
          <p>أُصدر بواسطة {session.name} ({session.role}) — {new Date().toLocaleString('en-CA', { hour12: false })}.</p>
        </footer>
      </main>
      <div className="print-footer">InvestNow · {app.code} · سري — يُعد لصاحب الطلب ولجنة الائتمان</div>
    </div>
  );
}
