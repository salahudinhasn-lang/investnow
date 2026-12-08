import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import type { ValuationResult } from '@/lib/valuation/types';
import { buildChecklist, buildExtras, computeDecision, type VerificationState } from '@/lib/valuation/verify';
import { computeFundingScore } from '@/lib/valuation/funding-score';
import { LANGUAGE_COOKIE, isLang, type Lang } from '@/lib/i18n';
import bankJson from '../../../../../data/valuation_questions.json';
import enJson from '../../../../../data/valuation_en.json';
import { LangToggle } from '@/components/LangToggle';
import { PrintButton } from '@/components/valuation/PrintButton';
import { fmtDate, fmtHijri } from '@/lib/format';

export const dynamic = 'force-dynamic';

const fmt = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const millions = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (v / 1_000_000).toFixed(2) + 'M');

const STAGE: Record<string, [string, string]> = {
  idea: ['فكرة', 'Idea'], seed: ['بذرة', 'Seed'], early: ['نمو مبكر', 'Early'], growth: ['نمو', 'Growth'], mature: ['ناضجة', 'Mature'],
};
const COUNTRY: Record<string, [string, string]> = {
  SA: ['السعودية', 'Saudi Arabia'], AE: ['الإمارات', 'UAE'], QA: ['قطر', 'Qatar'], KW: ['الكويت', 'Kuwait'], BH: ['البحرين', 'Bahrain'], OM: ['عمان', 'Oman'],
};

export default async function DecisionReportPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const { id } = await params;
  if (!session) redirect(`/login?next=/valuation/${id}/report`);

  const jar = await cookies();
  const raw = jar.get(LANGUAGE_COOKIE)?.value;
  const lang: Lang = isLang(raw) ? raw : 'ar';
  const en = lang === 'en';

  const row = await prisma.valuation.findUnique({
    where: { id },
    include: { documents: { select: { id: true, itemKey: true, name: true, createdAt: true } } },
  });
  if (!row) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">{en ? 'Valuation not found' : 'التقييم غير موجود'}</h1>
        </div>
      </main>
    );
  }
  const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
  if (!seesAll && row.ownerId !== session.uid) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">{en ? 'No access to this file' : 'لا تملك صلاحية هذا الملف'}</h1>
        </div>
      </main>
    );
  }

  const answers = JSON.parse(row.inputsJson) as Record<string, unknown>;
  const r = JSON.parse(row.resultsJson) as ValuationResult;
  let state: VerificationState = { items: {}, extras: {} };
  try {
    const p = JSON.parse(row.verificationJson) as VerificationState;
    state = { items: p.items ?? {}, extras: p.extras ?? {} };
  } catch {
    state = { items: {}, extras: {} };
  }
  const items = buildChecklist(answers);
  const extras = buildExtras(answers);
  const allQuestions = (bankJson as { sections: { questions: { id: string; options?: { value: string; label: string }[] }[] }[] }).sections.flatMap((s) => s.questions);
  const sectorCode = String(answers.sector ?? r.sector);
  const sectorAr = allQuestions.find((q) => q.id === 'sector')?.options?.find((o) => o.value === sectorCode)?.label ?? sectorCode;
  const sectorText = en ? ((enJson as { options: Record<string, string> }).options[sectorAr] ?? sectorAr) : sectorAr;
  const decision = computeDecision(answers, r, state);
  const fs = computeFundingScore(answers, r, state);
  const verified = items.filter((i) => state.items[i.key]?.verified);
  const pending = items.filter((i) => !state.items[i.key]?.verified);
  const docCount = row.documents.length;

  const T = {
    title: en ? 'Decision report — valuation, funding score and outcome' : 'تقرير القرار — التقييم والدرجة التمويلية والنتيجة',
    confidential: en ? 'Confidential · prepared for the applicant and the credit committee' : 'سري · يُعد لصاحب الطلب ولجنة الائتمان',
    asOf: en ? 'As of' : 'بتاريخ',
    company: en ? 'Company' : 'الشركة',
    sector: en ? 'Sector' : 'القطاع',
    stage: en ? 'Stage' : 'المرحلة',
    country: en ? 'Country' : 'الدولة',
    status: en ? 'File status' : 'حالة الملف',
    decision: en ? 'Decision' : 'القرار',
    final: en ? 'Final decision' : 'قرار نهائي',
    preliminary: en ? 'Preliminary decision' : 'قرار مبدئي',
    reasons: en ? 'Decision reasons' : 'أسباب القرار',
    valuation: en ? 'Valuation summary' : 'ملخص التقييم',
    ev: en ? 'Enterprise value' : 'قيمة المنشأة',
    equity: en ? 'Equity value' : 'قيمة حقوق الملكية',
    pre: en ? 'Pre-money' : 'قبل الاستثمار',
    sharePrice: en ? 'Price per share' : 'سعر السهم',
    post: en ? 'Post-money' : 'بعد الاستثمار',
    raise: en ? 'Round size' : 'مبلغ الجولة',
    stake: en ? 'Investor stake' : 'حصة المستثمر',
    range: en ? 'Confidence range' : 'نطاق الثقة',
    wacc: en ? 'Discount rate (WACC)' : 'معدل الخصم (WACC)',
    methods: en ? 'Method breakdown' : 'تفصيل أساليب التقييم',
    method: en ? 'Method' : 'الأسلوب',
    value: en ? 'Value (SAR)' : 'القيمة (ر.س)',
    weight: en ? 'Weight' : 'الوزن',
    notes: en ? 'Notes' : 'ملاحظات',
    notApplied: en ? 'Not applied' : 'غير مطبّق',
    scoreTitle: en ? 'Funding score' : 'الدرجة التمويلية',
    score: en ? 'Data completeness' : 'اكتمال البيانات',
    uncertainty: en ? 'Uncertainty band' : 'هامش عدم اليقين',
    scoreHint: en ? '0–10, moves with file quality and verification — not with promises.' : 'من 0 إلى 10، تتحرك مع جودة الملف والتحقق — لا مع الوعود.',
    part: en ? 'Component' : 'المكوّن',
    points: en ? 'Points' : 'النقاط',
    verification: en ? 'Document verification' : 'التحقق المستندي',
    item: en ? 'Required item' : 'البند المطلوب',
    result: en ? 'Status' : 'الحالة',
    verified: en ? 'Verified' : 'مُتحقق',
    pendingS: en ? 'Pending' : 'معلّق',
    rejected: en ? 'Rejected' : 'مرفوض',
    docs: en ? 'Documents' : 'المستندات',
    followups: en ? 'Follow-up questions' : 'الأسئلة الإضافية',
    question: en ? 'Question' : 'السؤال',
    answer: en ? 'Answer' : 'الإجابة',
    unanswered: en ? 'Not answered' : 'بلا إجابة',
    declarations: en ? 'Basis of preparation and limitations' : 'أساس الإعداد والحدود',
    basis: en
      ? 'This report combines (1) a six-method valuation, (2) a 0–10 funding score built from data completeness, document verification, round sizing, financial health and information consistency, and (3) a decision that only becomes final after every required document is verified and every follow-up is answered. Figures come from the applicant and are accepted only after documentary verification.'
      : 'يجمع هذا التقرير بين (1) تقييم بستة أساليب، (2) درجة تمويلية من 0 إلى 10 مبنية على اكتمال البيانات والتحقق المستندي ومنطقية حجم الجولة والصحة المالية واتساق المعلومات، و(3) قرار لا يصبح نهائيًا إلا بعد التحقق من كل مستند مطلوب والإجابة عن كل سؤال إضافي. الأرقام مصدرها صاحب الطلب ولا تُقبل إلا بعد التحقق المستندي.',
    limit: en
      ? 'A valuation of a private company is a range, not a price. The platform does not execute subscriptions or hold client funds; listing and subscription require the relevant capital-market authorisation.'
      : 'تقييم الشركة الخاصة نطاق لا سعر. المنصة لا تنفّذ الاكتتاب ولا تحتفظ بأموال العملاء؛ الطرح والاكتتاب يحتاجان الترخيص النظامي من هيئة السوق المالية.',
    refsTitle: en ? 'Reference standards' : 'المرجعيات المعيارية',
    refs: en
      ? [
          'IVS 101–105 — scope of work, bases of value, approaches and methods: the valuation design follows them.',
          'IFRS as adopted by SOCPA, and ZATCA for zakat and VAT: the basis for reading statements, EBITDA adjustments and cash flows.',
          'CMA Rules for Offering Securities and Continuing Obligations (crowdfunding runs through licensed arranging institutions), plus SAMA licensing and the PDPL (SDAIA) for data protection.',
        ]
      : [
          'معايير التقييم الدولية IVS 101–105 — نطاق العمل وأسس القيمة والأساليب، وعليها بُني منهج التقييم.',
          'المعايير الدولية للتقرير المالي IFRS كما اعتمدتها SOCPA، ومعالجة الزكاة والضريبة لدى هيئة الزكاة والضريبة والجمارك — أساس قراءة القوائم وتعديلات EBITDA والتدفقات.',
          'قواعد طرح الأوراق المالية والالتزامات المستمرة لدى هيئة السوق المالية (التمويل الجماعي عبر مؤسسات مرخّصة بنشاط الترتيب)، مع ترخيص البنك المركزي السعودي ونظام حماية البيانات الشخصية (سدايا).',
        ],
    refsNote: en
      ? 'This report is an analytical decision support document. It is not a statutory valuation signed by a valuer licensed by the Saudi Authority for Accredited Valuers (Taqeem), nor an audit, nor an investment recommendation.'
      : 'هذا التقرير مستند تحليلي لدعم القرار، وليس تقييمًا نظاميًا موقّعًا من مقيّم مرخّص من الهيئة السعودية للمقيمين المعتمدين (تقييم)، ولا مراجعة حسابات، ولا توصية استثمارية.',
    prepared: en ? 'Prepared by' : 'أُعدّ بواسطة',
    reviewed: en ? 'Reviewed by' : 'روجع بواسطة',
    committee: en ? 'Credit committee' : 'لجنة الائتمان',
    system: en ? 'InvestNow engine (automated)' : 'محرك InvestNow (آلي)',
    print: en ? 'Print / PDF' : 'طباعة / PDF',
    back: en ? 'Back to verification' : 'رجوع إلى التحقق',
    valuationFile: en ? 'Valuation file' : 'ملف التقييم',
    sectorWord: en ? 'Sector' : 'القطاع',
    drivers: en ? 'Value drivers' : 'محركات القيمة',
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc] print:bg-white">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-sm font-extrabold text-white">I</span>
            <span className="font-extrabold text-brand-800">InvestNow</span>
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">{T.title}</span>
          <div className="ms-auto flex items-center gap-2">
            <LangToggle compact />
            <Link href={`/valuation/${row.id}/verify`} className="btn-ghost !py-1.5 text-xs">{T.back}</Link>
            <PrintButton label={T.print} />
          </div>
        </div>
      </header>

      <main className="report-sheet mx-auto max-w-5xl space-y-4 px-4 py-6 print:py-0">
        {/* ترويسة التقرير */}
        <section className="card print-keep p-6 print:border-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-brand-600">InvestNow</div>
              <h1 className="mt-1 text-2xl font-extrabold leading-9 text-slate-900">{T.title}</h1>
              <div className="mt-1 text-xs text-slate-500">{T.confidential}</div>
            </div>
            <div className="text-end text-[11px] text-slate-500">
              <div className="num font-bold">{row.code}</div>
              <div className="mt-0.5">{T.asOf}</div>
              <div dir="rtl">{en ? 'Gregorian' : 'ميلادي'} <span dir="ltr" className="num">{fmtDate(row.updatedAt)}</span></div>
              <div dir="rtl">{en ? 'Hijri' : 'هجري'} <span dir="ltr" className="num">{fmtHijri(row.updatedAt)}</span></div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [T.company, row.companyName],
              [T.sector, sectorText],
              [T.stage, (STAGE[row.stage] ?? [row.stage, row.stage])[en ? 1 : 0]],
              [T.country, (COUNTRY[row.country] ?? [row.country, row.country])[en ? 1 : 0]],
            ].map(([l, v]) => (
              <div key={String(l)}>
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{l}</div>
                <div className="text-sm font-bold text-slate-800">{v}</div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{decision.ready ? T.final : T.preliminary}</div>
              <div className="text-xl font-extrabold text-slate-900">{en ? decision.levelEn : decision.level}</div>
            </div>
            <div className="ms-auto text-end">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{T.scoreTitle}</div>
              <div className="text-2xl font-extrabold text-brand-800 num">{fs.score.toFixed(1)} / 10</div>
              <div className="text-[11px] font-bold text-slate-500">{en ? fs.bandEn : fs.band}</div>
            </div>
          </div>

          <div className="mt-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{T.reasons}</div>
            <ul className="mt-1 space-y-1 text-sm leading-6 text-slate-700">
              {(en ? decision.reasonsEn : decision.reasons).map((x) => (<li key={x}>· {x}</li>))}
            </ul>
          </div>
        </section>

        {/* التقييم */}
        <section className="card p-6 print:break-inside-avoid">
          <h2 className="text-lg font-extrabold text-slate-900">{T.valuation}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              [T.ev, millions(r.weightedEv)],
              [T.sharePrice, r.sharePrice != null ? fmt(r.sharePrice, 2) + ' ر.س' : '—'],
              [T.pre, millions(r.preMoney)],
              [T.post, millions(r.postMoney)],
              [T.raise, millions(r.investment)],
              [T.stake, r.investorStakePct != null ? (r.investorStakePct * 100).toFixed(1) + '%' : '—'],
            ].map(([l, v]) => (
              <div key={String(l)} className="rounded-lg border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{l}</div>
                <div className="num text-lg font-extrabold text-slate-800">{v}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-slate-500">
            <span>{T.range}: <span className="num">{millions(r.valueLow)} – {millions(r.valueHigh)}</span></span>
            <span>{T.uncertainty}: <span className="num">±{Math.round((r.rangePct ?? 0.22) * 100)}%</span></span>
            {r.wacc != null && <span>{T.wacc}: <span className="num">{(r.wacc * 100).toFixed(1)}%</span></span>}
            <span>{T.score}: <span className="num">{(r.completeness * 100).toFixed(0)}%</span></span>
          </div>

          <div className="mt-4 scroll-x">
            <table className="tbl cols-method">
              <colgroup><col style={{ width: '20%' }} /><col style={{ width: '14%' }} /><col style={{ width: '7%' }} /><col style={{ width: '59%' }} /></colgroup>
              <thead>
                <tr><th>{T.method}</th><th>{T.value}</th><th>{T.weight}</th><th>{T.notes}</th></tr>
              </thead>
              <tbody>
                {r.methods.map((m) => (
                  <tr key={m.key}>
                    <td className="font-semibold">{m.label}</td>
                    <td className="num">{m.applied && m.value !== null ? fmt(m.value) : T.notApplied}</td>
                    <td className="num">{Math.round(m.weight * 100)}%</td>
                    <td className="text-[11px] leading-5 text-slate-500">{m.notes.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {r.drivers.length > 0 && (
            <div className="print-keep mt-4 print:hidden">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{T.drivers}</div>
              <ul className="mt-1 flex flex-wrap gap-2">
                {r.drivers.map((d) => (<li key={d} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-700">{d}</li>))}
              </ul>
            </div>
          )}
        </section>

        {/* الدرجة التمويلية */}
        <section className="card print-keep p-6 print:break-inside-avoid">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{T.scoreTitle}</h2>
              <p className="mt-1 text-xs text-slate-500">{T.scoreHint}</p>
            </div>
            <div className="text-end">
              <div className="num text-3xl font-extrabold text-brand-800">{fs.score.toFixed(1)}</div>
              <div className="text-[11px] font-bold text-slate-500">{en ? fs.bandEn : fs.band} · /10</div>
            </div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-gradient-to-l from-brand-600 to-emerald-500" style={{ width: `${fs.score * 10}%` }} />
          </div>
          <div className="mt-4 scroll-x">
            <table className="tbl cols-parts">
              <colgroup><col style={{ width: '27%' }} /><col style={{ width: '12%' }} /><col style={{ width: '61%' }} /></colgroup>
              <thead><tr><th>{T.part}</th><th>{T.points}</th><th>{T.notes}</th></tr></thead>
              <tbody>
                {fs.parts.map((p) => (
                  <tr key={p.key}>
                    <td className="font-semibold">{en ? p.labelEn : p.label}</td>
                    <td className="num">{p.points.toFixed(1)} / {p.max}</td>
                    <td className="text-[11px] leading-5 text-slate-500">{en ? p.noteEn : p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* التحقق */}
        <section className="card p-6 print:break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">{T.verification}</h2>
            <div className="text-[11px] font-bold text-slate-500 num">{verified.length}/{items.length} · {T.docs}: {docCount}</div>
          </div>
          <div className="mt-3 scroll-x">
            <table className="tbl cols-verify">
              <colgroup><col style={{ width: '44%' }} /><col style={{ width: '12%' }} /><col style={{ width: '44%' }} /></colgroup>
              <thead><tr><th>{T.item}</th><th>{T.result}</th><th>{T.docs}</th></tr></thead>
              <tbody>
                {items.map((i) => {
                  const st = state.items[i.key] ?? {};
                  const label = st.verified ? T.verified : st.rejected ? T.rejected : T.pendingS;
                  return (
                    <tr key={i.key}>
                      <td className="font-semibold">{en ? i.labelEn : i.label}</td>
                      <td>
                        <span className={`badge ${st.verified ? 'bg-emerald-100 text-emerald-800' : st.rejected ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{label}</span>
                      </td>
                      <td className="text-[11px] text-slate-500">{st.docName ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pending.length > 0 && (
            <p className="mt-2 text-[11px] leading-5 text-amber-700">
              {en ? `${pending.length} item(s) still pending — the decision stays preliminary until they are verified.` : `${pending.length} بندًا لا يزال معلّقًا — يبقى القرار مبدئيًا حتى التحقق منها.`}
            </p>
          )}
        </section>

        {/* الأسئلة الإضافية */}
        {extras.length > 0 && (
          <section className="card p-6 print:break-inside-avoid">
            <h2 className="text-lg font-extrabold text-slate-900">{T.followups}</h2>
            <div className="mt-3 space-y-3">
              {extras.map((e) => (
                <div key={e.key} className="rounded-lg border border-slate-200 p-3">
                  <div className="text-sm font-semibold leading-6 text-slate-800">{en ? e.qEn : e.q}</div>
                  <div className="mt-1 text-sm leading-6 text-slate-600">
                    {state.extras?.[e.key]?.trim() || <span className="text-amber-600">{T.unanswered}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* الأسس والحدود */}
        <section className="card p-6 print:break-inside-avoid">
          <h2 className="text-lg font-extrabold text-slate-900">{T.declarations}</h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">{T.basis}</p>
          <p className="mt-2 text-[11px] leading-6 text-slate-400">{T.limit}</p>
          <div className="print-keep mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{T.refsTitle}</div>
            <ul className="refs-list mt-1 space-y-0.5 text-[10px] leading-5 text-slate-600">
              {T.refs.map((x) => (<li key={x}>· {x}</li>))}
            </ul>
            <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-[10px] leading-5 text-slate-500">{T.refsNote}</p>
          </div>
          <div className="sig-grid print-keep mt-5 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
            {[T.prepared, T.reviewed, T.committee].map((s, i) => (
              <div key={s}>
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{s}</div>
                <div className="mt-1 text-xs font-semibold text-slate-700">{i === 0 ? T.system : i === 1 ? '—' : '—'}</div>
                <div className="sig-line mt-6 border-t border-dashed border-slate-300 pt-1 text-[10px] text-slate-400">{en ? 'Signature / date' : 'التوقيع / التاريخ'}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/valuation/${row.id}/verify`} className="btn-primary">{T.back}</Link>
          <Link href={`/valuation/${row.id}`} className="btn-ghost">{T.valuationFile}</Link>
          <Link href="/valuation" className="btn-ghost">{en ? 'New valuation' : 'تقييم جديد'}</Link>
        </div>
      </main>
      <div className="print-footer">InvestNow · {row.code} · {T.confidential}</div>
    </div>
  );
}
