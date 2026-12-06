import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import type { ValuationResult } from '@/lib/valuation/types';
import { PrintButton } from '@/components/valuation/PrintButton';

export const dynamic = 'force-dynamic';

const fmt = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);

const millions = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v / 1_000_000).toFixed(2)}M`);

const STAGE_LABEL: Record<string, string> = { idea: 'فكرة', seed: 'بذرة', early: 'نمو مبكر', growth: 'نمو', mature: 'ناضجة' };
const COUNTRY_LABEL: Record<string, string> = { SA: 'السعودية', AE: 'الإمارات', QA: 'قطر', KW: 'الكويت', BH: 'البحرين', OM: 'عمان' };
const SECTOR_LABEL: Record<string, string> = {
  tech: 'تقنية وبرمجيات', fintech: 'تقنية مالية', services: 'خدمات', retail: 'تجزئة',
  food_beverage: 'أغذية ومشروبات', manufacturing: 'تصنيع', logistics: 'لوجستيات',
  healthcare: 'رعاية صحية', education: 'تعليم', construction: 'مقاولات',
  real_estate: 'عقار', energy: 'طاقة', media: 'إعلام', telecom: 'اتصالات', utilities: 'مرافق',
};

export default async function ValuationResultPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const { id } = await params;
  if (!session) redirect(`/login?next=/valuation/${id}`);

  const row = await prisma.valuation.findUnique({ where: { id } });
  if (!row) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">التقييم غير موجود</h1>
          <Link href="/valuation" className="btn-primary mt-4 inline-flex">ابدأ تقييمًا جديدًا</Link>
        </div>
      </main>
    );
  }
  const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
  if (!seesAll && row.ownerId !== session.uid) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">لا تملك صلاحية عرض هذا التقييم</h1>
          <Link href="/valuation" className="btn-primary mt-4 inline-flex">تقييم جديد</Link>
        </div>
      </main>
    );
  }

  const r = JSON.parse(row.resultsJson) as ValuationResult;
  const answered = Object.values(JSON.parse(row.inputsJson) as Record<string, unknown>).filter((v) => v !== '' && v !== null && v !== undefined).length;

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="bg-white border-b border-slate-200 print:hidden">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/" className="font-extrabold text-brand-800">InvestNow</Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">تقييم محفوظ</span>
          <div className="ms-auto flex gap-2">
            <Link href={`/valuation/${row.id}/verify`} className="btn-primary !py-1.5">التحقق والقرار</Link>
            <Link href={`/valuation/${row.id}/report`} className="btn-ghost !py-1.5">تقرير القرار</Link>
            <Link href="/applications" className="btn-ghost !py-1.5">مساحة العمل</Link>
            <PrintButton />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        <div className="card p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-brand-600 num">{row.code}</div>
              <h1 className="text-2xl font-extrabold text-slate-800 mt-1">{row.companyName}</h1>
              <div className="text-sm text-slate-500 mt-1">
                {COUNTRY_LABEL[row.country] ?? row.country} · {STAGE_LABEL[row.stage] ?? row.stage} · {SECTOR_LABEL[r.sector] ?? r.sector}
              </div>
            </div>
            <div className="text-end">
              <div className="text-[11px] text-slate-500 font-semibold">القيمة المتوسطة</div>
              <div className="text-3xl font-extrabold text-brand-800 num">{millions(row.valueMid)}</div>
              <div className="text-xs text-slate-500 num">{millions(row.valueLow)} — {millions(row.valueHigh)} ر.س</div>
            </div>
          </div>

          <div className="mt-5 h-3 rounded-full bg-slate-100 relative overflow-hidden">
            <div className="absolute inset-y-0 start-[10%] end-[10%] bg-gradient-to-l from-brand-600 to-brand-300" />
            <div className="absolute inset-y-[-3px] start-1/2 w-[3px] bg-slate-900" />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-slate-400 num">
            <span>{millions(row.valueLow)}</span>
            <span>نطاق الثقة ±{Math.round((r.rangePct ?? 0.22) * 100)}% · إكمال {Math.round((r.completeness ?? 0) * 100)}%</span>
            <span>{millions(row.valueHigh)}</span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['قيمة المنشأة (EV)', millions(r.weightedEv)],
            ['قيمة حقوق الملكية', millions(r.equityValue)],
            ['قبل الاستثمار', millions(r.preMoney)],
            ['حصة المستثمر', r.investorStakePct != null ? `${(r.investorStakePct * 100).toFixed(1)}%` : '—'],
          ].map(([l, v]) => (
            <div key={l} className="card p-4">
              <div className="text-[11px] text-slate-500 font-semibold">{l}</div>
              <div className="text-lg font-extrabold text-slate-800 num">{v}</div>
            </div>
          ))}
        </div>

        <div className="card p-5">
          <h2 className="font-extrabold text-slate-800">تفصيل الأساليب</h2>
          <div className="mt-3 scroll-x">
            <table className="tbl">
              <thead><tr><th>الأسلوب</th><th>القيمة (ر.س)</th><th>الوزن</th><th>الملاحظات</th></tr></thead>
              <tbody>
                {r.methods.map((m) => (
                  <tr key={m.key}>
                    <td className="font-semibold">{m.label}</td>
                    <td className="num">{m.applied && m.value !== null ? fmt(m.value) : 'غير مطبّق'}</td>
                    <td className="num">{Math.round(m.weight * 100)}%</td>
                    <td className="text-[11px] text-slate-500 leading-5">{m.notes.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.wacc != null && <p className="text-xs text-slate-500 mt-2">WACC المستخدم: <span className="num">{(r.wacc * 100).toFixed(1)}%</span></p>}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="card p-5">
            <h2 className="font-extrabold text-slate-800">محركات القيمة</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {r.drivers.map((d) => (
                <li key={d} className="flex gap-2"><span className="text-brand-500">◆</span><span className="leading-6">{d}</span></li>
              ))}
            </ul>
          </div>
          <div className="card p-5">
            <h2 className="font-extrabold text-slate-800">ملاحظات المنهجية</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {(r.notes.length ? r.notes : ['لا ملاحظات — البيانات مكتملة نسبيًا']).map((n) => (
                <li key={n} className="flex gap-2"><span className="text-amber-500">•</span><span className="leading-6">{n}</span></li>
              ))}
            </ul>
            <div className="mt-3 text-[11px] text-slate-400">عدد الأجوبة المحفوظة: <span className="num">{answered}</span></div>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-extrabold text-slate-800">كيف تقرأ هذا التقييم؟</h2>
          <p className="mt-2 text-sm text-slate-600 leading-7">
            القيمة المتوسطة هي نقطة التفاوض، والنطاق يعكس عدم اليقين — ليس عيبًا في الحساب بل واقع الشركات الخاصة.
            كلما اقتربت من المستثمر، جهّز إجاباتك عن الأسئلة ذات الأثر الأكبر: نمو الإيراد، هامش EBITDA، عمر الشركة،
            جودة الفريق، وتركّز العملاء. النطاق يتسع تلقائيًا إذا كانت إجاباتك أقل من 70% من بنك الأسئلة.
          </p>
          <p className="mt-3 text-[11px] text-slate-400 leading-6">{r.disclaimer}</p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/valuation/${row.id}/verify`} className="btn-primary">التحقق والقرار</Link>
          <Link href={`/valuation/${row.id}/report`} className="btn-ghost">تقرير القرار الكامل</Link>
          <Link href="/valuation" className="btn-ghost">تقييم جديد</Link>
        </div>
      </main>
    </div>
  );
}

