import Link from 'next/link';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth';
import { LangToggle } from '@/components/LangToggle';
import { LANGUAGE_COOKIE, isLang, type Lang } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'InvestNow | Crowdfunding, valuation and credit rating for companies',
  description:
    'InvestNow is an equity crowdfunding platform: six-method valuation, a 64-question credit rating, documentary verification and a decision report for companies at every stage and sector.',
};

type Bi = { ar: string; en: string };

const METHODS: { t: Bi; s: string; d: Bi }[] = [
  { t: { ar: 'بطاقة الأداء', en: 'Scorecard' }, s: 'Scorecard', d: { ar: 'مقارنة بعوامل الفريق والسوق والمنتج والمنافسة، بعيدًا عن الأرقام المضخّمة.', en: 'Benchmarked on team, market, product and competition — no inflated numbers.' } },
  { t: { ar: 'طريقة Berkus', en: 'Berkus method' }, s: 'Berkus', d: { ar: 'تقييم ما قبل الإيراد على خمسة عوامل: الفكرة، النموذج، الفريق، العلاقات، المبيعات.', en: 'Pre-revenue valuation across five factors: idea, model, team, relationships, sales.' } },
  { t: { ar: 'مجموع عوامل المخاطر', en: 'Risk factor summation' }, s: 'RFS', d: { ar: 'اثنا عشر عامل خطر قابلًا للقياس يعدّلون القيمة صعودًا وهبوطًا.', en: 'Twelve measurable risk factors adjust the base value up or down.' } },
  { t: { ar: 'طريقة رأس المال الجريء', en: 'Venture capital method' }, s: 'VC', d: { ar: 'قيمة الخروج المتوقعة مخصومة بمعدل العائد المستهدف للمستثمر.', en: 'Expected exit value discounted at the investor’s target return.' } },
  { t: { ar: 'التدفقات المخصومة', en: 'Discounted cash flow' }, s: 'DCF', d: { ar: 'توقعات سبع سنوات مع WACC يضم علاوة الدولة والحجم والمرحلة، وقيمة نهائية بمضاعف خروج.', en: 'Seven-year forecast with a WACC that prices country, size and stage risk, plus a terminal value.' } },
  { t: { ar: 'مضاعفات السوق', en: 'Market multiples' }, s: 'Multiples', d: { ar: 'EV/EBITDA وEV/Revenue من نطاقات السوق السعودي والخليجي لكل قطاع.', en: 'EV/EBITDA and EV/Revenue from Saudi and Gulf sector ranges.' } },
];

const STEPS: { n: string; t: Bi; d: Bi }[] = [
  { n: '01', t: { ar: 'قدّم شركتك وأجب', en: 'Apply and answer' }, d: { ar: 'أي مرحلة وأي قطاع: 95 سؤالًا في تسعة محاور، مع رفع القوائم والمستندات.', en: 'Any stage, any sector: 95 questions across nine sections, with statements and documents.' } },
  { n: '02', t: { ar: 'تقييم وتصنيف آلي', en: 'Valuation and rating' }, d: { ar: 'قيمة بستة أساليب، ودرجة ائتمانية ببوابات قرار — بلا تفاوض على المنهجية.', en: 'A six-method value and a credit score with decision gates — methodology is never negotiated.' } },
  { n: '03', t: { ar: 'تحقق مستندي', en: 'Documentary verification' }, d: { ar: 'قبول مبدئي مشروط: نطلب إثبات كل رقم وإجابة، وأسئلة إضافية عند التناقض.', en: 'Conditional preliminary acceptance: every figure and answer needs evidence, plus follow-ups on inconsistencies.' } },
  { n: '04', t: { ar: 'قرار وتقرير كامل', en: 'Decision and full report' }, d: { ar: 'تقرير واحد: القوائم، التقييم، الدرجة التمويلية، القرار وأسبابه — جاهز للمستثمرين.', en: 'One report: statements, valuation, funding score, the decision and its reasons — investor ready.' } },
];

const AUDIENCE: { t: Bi; d: Bi; points: Bi[]; cta: Bi; href: string }[] = [
  {
    t: { ar: 'للشركات طالبة التمويل', en: 'For companies raising capital' },
    d: { ar: 'من الفكرة إلى ما قبل الطرح، وفي أي قطاع. تعرف قيمتك وموقعك الائتماني قبل أن تدخل جولة، وتعرف بالضبط ما ينقصك.', en: 'From idea to pre-IPO, in any sector. Know your value and credit position before you enter a round — and exactly what is missing.' },
    points: [
      { ar: 'نطاق قيمة مع حصة المستثمر', en: 'A value range and investor stake' },
      { ar: 'درجة تمويلية وقرار مبدئي خلال دقائق', en: 'Funding score and preliminary decision in minutes' },
      { ar: 'قائمة مستندات واضحة قبل القرار النهائي', en: 'A clear document list before the final decision' },
    ],
    cta: { ar: 'ابدأ التقييم', en: 'Start the valuation' },
    href: '/valuation',
  },
  {
    t: { ar: 'للمستثمرين واللجان', en: 'For investors and committees' },
    d: { ar: 'مقياس واحد لكل الفرص: قوائم متوازنة ومتحققة، تقييم بمنهجية معلنة، ودرجة ائتمانية مع أسباب القرار — لا عروض لفظية.', en: 'One yardstick for every opportunity: balanced and verified statements, a disclosed methodology, and a rated decision with reasons — not pitches.' },
    points: [
      { ar: 'مقارنة فرص بمراحل وقطاعات مختلفة', en: 'Compare opportunities across stages and sectors' },
      { ar: 'بوابات رفض وإيقاف معلنة', en: 'Published rejection and halt gates' },
      { ar: 'تقرير قرار قابل للطباعة والتدقيق', en: 'A printable, auditable decision report' },
    ],
    cta: { ar: 'دخول المستثمرين', en: 'Investor sign in' },
    href: '/login',
  },
];

const STANDARDS: { t: Bi; d: Bi }[] = [
  { t: { ar: 'مضاعفات السوق المحلي', en: 'Local market multiples' }, d: { ar: 'EV/EBITDA وEV/Revenue لكل قطاع في السعودية والخليج، لا متوسطات مستوردة.', en: 'Sector EV/EBITDA and EV/Revenue for Saudi Arabia and the Gulf, not imported averages.' } },
  { t: { ar: 'زكاة وضريبة حسب النظام', en: 'Zakat and tax by statute' }, d: { ar: 'معدل فعلي مشتق من النظام، لا نسبة افتراضية.', en: 'An effective rate derived from the applicable regime, not a default assumption.' } },
  { t: { ar: 'قوائم متوازنة أو لا قرار', en: 'Balanced statements or no decision' }, d: { ar: 'أصول = خصوم + حقوق ملكية لكل سنة، والفرق يوقف القرار.', en: 'Assets = liabilities + equity for every year; any difference halts the decision.' } },
  { t: { ar: 'أثر واضح للملكية الفكرية', en: 'IP and licensing treated explicitly' }, d: { ar: 'ملكية التقنية والتراخيص التنظيمية عوامل خطر لا تُتجاوز.', en: 'Technology ownership and regulatory licences are risk factors that cannot be skipped.' } },
];

const TRUST: { v: string; l: Bi }[] = [
  { v: '6', l: { ar: 'أساليب تقييم', en: 'valuation methods' } },
  { v: '95', l: { ar: 'سؤال تقييم', en: 'valuation questions' } },
  { v: '64', l: { ar: 'سؤال تصنيف', en: 'rating questions' } },
  { v: '0–10', l: { ar: 'درجة تمويلية', en: 'funding score' } },
];

export default async function HomePage() {
  const jar = await cookies();
  const raw = jar.get(LANGUAGE_COOKIE)?.value;
  const lang: Lang = isLang(raw) ? raw : 'ar';
  const en = lang === 'en';
  const L = (o: Bi) => (en ? o.en : o.ar);
  // الجلسة تُقرأ هنا حتى تعرض الصفحة الرئيسية حالة الدخول بدل دعوة لدخول جديد
  const session = await getSession();

  return (
    <div className="min-h-screen bg-sand-50">
      {/* الترويسة */}
      <header className="sticky top-0 z-50 border-b border-brand-900/10 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="relative grid h-9 w-9 place-items-center rounded-lg bg-brand-800 text-sm font-extrabold text-white">
              I
              <span className="absolute -bottom-1 -end-1 h-2.5 w-2.5 rounded-full bg-gold-500 ring-2 ring-white" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-brand-900">InvestNow</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm font-semibold text-slate-600 md:flex">
            <Link href="/valuation" className="hover:text-brand-800">{en ? 'Valuation' : 'التقييم'}</Link>
            <Link href="/valuation/methodology" className="hover:text-brand-800">{en ? 'Methodology' : 'المنهجية'}</Link>
            <Link href="#decision" className="hover:text-brand-800">{en ? 'How we decide' : 'كيف نقرر'}</Link>
            <Link href="/applications" className="hover:text-brand-800">{en ? 'Workspace' : 'مساحة العمل'}</Link>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LangToggle compact />
            {session ? (
              <>
                <span className="hidden text-[11px] font-semibold text-slate-500 sm:inline">
                  {en ? 'Signed in as' : 'مسجّل الدخول'} {session.name}
                </span>
                <Link href="/applications" className="btn-primary !py-1.5 text-xs">
                  {en ? 'Workspace' : 'مساحة العمل'}
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-ghost !py-1.5 text-xs">{en ? 'Sign in' : 'دخول'}</Link>
                <Link href="/valuation" className="btn-primary !py-1.5 text-xs">{en ? 'Start' : 'ابدأ'}</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* الواجهة الرئيسية */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="pattern-geo absolute inset-0 opacity-40" aria-hidden />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-500/70 to-transparent" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-gold-500/30 bg-white/5 px-3 py-1 text-[11px] font-bold text-gold-200">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-500" />
              {en ? 'Equity crowdfunding · valuation and rating before listing' : 'تمويل جماعي · تقييم وتصنيف قبل الطرح'}
            </div>
            <h1 className="mt-5 text-3xl font-extrabold leading-[1.35] tracking-tight sm:text-4xl lg:text-5xl lg:leading-[1.25]">
              {en ? 'Raise capital for your company' : 'اجمع تمويلًا لشركتك'}
              <span className="mt-1 block text-gold-200">{en ? 'on a scale investors understand' : 'بمقياس يفهمه المستثمر'}</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-7 text-brand-100/90 sm:text-base sm:leading-8">
              {en
                ? 'InvestNow takes a company at any stage and in any sector through one path: valuation, credit rating, documentary verification and a decision that states acceptance, conditions or rejection — with reasons.'
                : 'تأخذ InvestNow الشركة في أي مرحلة وأي قطاع عبر مسار واحد: تقييم مالي، تصنيف ائتماني، تحقق مستندي، وقرار يقول القبول أو الشروط أو الرفض — مع الأسباب.'}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/valuation" className="btn-gold px-5 py-2.5 text-sm">{en ? 'List your company' : 'قدّم شركتك للطرح'}</Link>
              <Link href="#decision" className="btn border border-white/25 bg-white/5 px-5 py-2.5 text-sm text-white hover:bg-white/10">
                {en ? 'How the decision is made' : 'كيف يُتخذ القرار؟'}
              </Link>
            </div>
            <dl className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-4 border-t border-white/10 pt-6 sm:grid-cols-4">
              {TRUST.map((s) => (
                <div key={s.v}>
                  <dt className="num text-2xl font-extrabold text-white">{s.v}</dt>
                  <dd className="mt-0.5 text-[11px] font-semibold text-brand-100/80">{L(s.l)}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* بطاقة قرار توضيحية */}
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-gold-500/10 blur-2xl" aria-hidden />
            <div className="relative rounded-2xl border border-white/15 bg-white p-5 text-slate-800 shadow-soft">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{en ? 'Decision report' : 'تقرير القرار'}</div>
                  <div className="text-sm font-extrabold text-slate-900">{en ? 'Sample company · Seed · SaaS' : 'شركة نموذجية · بذرة · برمجيات'}</div>
                </div>
                <span className="badge bg-gold-50 text-gold-700">{en ? 'Illustrative' : 'نموذج توضيحي'}</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold text-slate-400">{en ? 'Valuation range' : 'نطاق التقييم'}</div>
                  <div className="num text-lg font-extrabold text-brand-900">3.76M — 6.56M</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold text-slate-400">{en ? 'Funding score' : 'الدرجة التمويلية'}</div>
                  <div className="num text-lg font-extrabold text-brand-900">7.4 / 10</div>
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-emerald-50 p-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800">
                  <span>{en ? 'Preliminary: conditional acceptance' : 'مبدئي: قبول مشروط'}</span>
                  <span className="num">68%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-100">
                  <div className="h-full w-[68%] bg-emerald-600" />
                </div>
                <div className="mt-1.5 text-[10px] leading-5 text-emerald-900/80">
                  {en ? '3 of 5 required documents verified · 1 follow-up pending' : '3 من 5 مستندات مُتحققة · سؤال إضافي معلّق'}
                </div>
              </div>

              <ul className="mt-3 space-y-1.5 text-[11px] leading-5 text-slate-600">
                {(en
                  ? ['Statements balanced for 2025', 'Top-3 customer concentration 41% → follow-up', 'Final decision locked until all documents verified']
                  : ['القوائم متوازنة لعام 2025', 'تركّز أعلى 3 عملاء 41% ← سؤال إضافي', 'القرار النهائي مقفل حتى التحقق من كل المستندات']
                ).map((x) => (
                  <li key={x} className="flex gap-2"><span className="text-gold-600">◆</span>{x}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* كيف يعمل */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-gold-600">{en ? 'The path' : 'المسار'}</div>
            <h2 className="mt-1 text-2xl font-extrabold text-brand-900">{en ? 'From application to a funded round' : 'من الطلب إلى جولة ممولة'}</h2>
          </div>
          <p className="max-w-md text-xs leading-6 text-slate-500">
            {en ? 'Four steps, one file. Nothing is skipped and nothing is negotiated: the same standard applies to every company.' : 'أربع خطوات وملف واحد. لا يُختصر شيء ولا يُتفاوض عليه: المعيار نفسه لكل شركة.'}
          </p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-5">
              <div className="num text-xs font-extrabold text-gold-600">{s.n}</div>
              <div className="mt-2 text-sm font-extrabold text-slate-900">{L(s.t)}</div>
              <p className="mt-1.5 text-[11px] leading-6 text-slate-500">{L(s.d)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* الجمهور */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-14 md:grid-cols-2">
          {AUDIENCE.map((a) => {
            const isInvestorCard = a.href === '/login';
            const href = isInvestorCard && session ? '/applications' : a.href;
            const cta = isInvestorCard && session
              ? { ar: 'ادخل مساحة العمل', en: 'Open the workspace' }
              : a.cta;
            return (
            <div key={a.href} className="rounded-2xl border border-slate-200 bg-sand-50 p-6">
              <h3 className="text-lg font-extrabold text-brand-900">{L(a.t)}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-600">{L(a.d)}</p>
              <ul className="mt-4 space-y-2">
                {a.points.map((p) => (
                  <li key={p.ar} className="flex gap-2 text-[13px] leading-6 text-slate-700">
                    <span className="mt-0.5 text-brand-600">✓</span>{L(p)}
                  </li>
                ))}
              </ul>
              <Link href={href} className="mt-5 inline-flex text-sm font-bold text-brand-700 hover:text-brand-900">
                {L(cta)} <span className="ms-1">←</span>
              </Link>
            </div>
            );
          })}
        </div>
      </section>

      {/* محرك التقييم */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-gold-600">{en ? 'Valuation engine' : 'محرك التقييم'}</div>
            <h2 className="mt-1 text-2xl font-extrabold leading-9 text-brand-900">{en ? 'Six methods, weighted by stage — not one number pulled from thin air' : 'ستة أساليب بأوزان تتغير بالمرحلة — لا رقم واحد من الهواء'}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              {en
                ? 'Early companies lean on scorecard and Berkus; revenue companies lean on DCF and multiples. Every weight and every discount (DLOM, DLOC, WACC) is published in the methodology page.'
                : 'الشركات المبكرة تعتمد على بطاقة الأداء وBerkus، والشركات ذات الإيراد على DCF والمضاعفات. كل وزن وكل خصم (DLOM وDLOC وWACC) منشور في صفحة المنهجية.'}
            </p>
            <Link href="/valuation/methodology" className="mt-4 inline-flex text-sm font-bold text-brand-700 hover:text-brand-900">
              {en ? 'Read the methodology' : 'اقرأ المنهجية'} <span className="ms-1">←</span>
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {METHODS.map((m) => (
              <div key={m.s} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-800">{L(m.t)}</span>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{m.s}</span>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">{L(m.d)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* كيف نقرر */}
      <section id="decision" className="bg-brand-900 py-14 text-white">
        <div className="mx-auto max-w-6xl px-4">
          <div className="max-w-3xl">
            <div className="text-[11px] font-bold uppercase tracking-widest text-gold-300">{en ? 'Decision architecture' : 'هندسة القرار'}</div>
            <h2 className="mt-1 text-2xl font-extrabold leading-9">{en ? 'No figure passes without evidence, and no final decision before verification closes' : 'لا رقم يمر بلا إثبات، ولا قرار نهائي قبل إغلاق التحقق'}</h2>
            <p className="mt-3 text-sm leading-7 text-brand-100/85">
              {en
                ? 'The platform separates three things that are usually mixed together: what the applicant claims, what the engine computes, and what has been verified. The decision is a function of all three.'
                : 'تفصل المنصة بين ثلاثة أمور تُخلط عادة: ما يقدّمه صاحب الطلب، وما يحسبه المحرك، وما تم التحقق منه. القرار دالة الثلاثة معًا.'}
            </p>
          </div>

          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {[
              {
                t: { ar: '1 · ما يُدَّعى', en: '1 · What is claimed' },
                d: { ar: 'أجوبة وقوائم وأرقام. تُقبل كمدخل، لكنها لا ترفع الدرجة قبل إثباتها.', en: 'Answers, statements and figures. Accepted as input, but they never raise the score before evidence.' },
                tag: { ar: 'مدخل', en: 'Input' },
              },
              {
                t: { ar: '2 · ما يُحسب', en: '2 · What is computed' },
                d: { ar: 'تقييم بستة أساليب، تصنيف ائتماني، وفحص توازن لكل سنة. المحرك لا يجامل.', en: 'Valuation across six methods, credit rating, and a balance check for every year. The engine does not flatter.' },
                tag: { ar: 'محرك', en: 'Engine' },
              },
              {
                t: { ar: '3 · ما يُتحقق', en: '3 · What is verified' },
                d: { ar: 'مستند لكل رقم أو إجابة جوهرية، وسؤال إضافي لكل تناقض. بعدها فقط يصبح القرار نهائيًا.', en: 'A document for every material figure or answer, and a follow-up for every inconsistency. Only then does the decision become final.' },
                tag: { ar: 'تحقق', en: 'Verification' },
              },
            ].map((c) => (
              <div key={c.tag.ar} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gold-300">{L(c.t)}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold">{L(c.tag)}</span>
                </div>
                <p className="mt-2 text-[12px] leading-6 text-brand-100/85">{L(c.d)}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-white/15">
            <div className="grid gap-px bg-white/10 sm:grid-cols-4">
              {[
                { t: { ar: 'قبول نهائي', en: 'Final approval' }, d: { ar: 'كل المستندات مُتحققة والأسئلة مُجابة', en: 'All documents verified, all follow-ups answered' } },
                { t: { ar: 'قبول بشروط', en: 'Conditional approval' }, d: { ar: 'تحقق مكتمل مع شرط قابل للقياس', en: 'Verified, with a measurable condition' } },
                { t: { ar: 'قبول مبدئي مشروط', en: 'Preliminary (conditional)' }, d: { ar: 'بيانات كافية، تحقق لم يكتمل', en: 'Enough data, verification incomplete' } },
                { t: { ar: 'رفض', en: 'Rejection' }, d: { ar: 'مستند غير قابل للإثبات أو بوابة رفض', en: 'Unverifiable document or a rejection gate' } },
              ].map((x, i) => (
                <div key={i} className="bg-brand-900 p-4">
                  <div className="text-sm font-extrabold text-white">{L(x.t)}</div>
                  <div className="mt-1 text-[11px] leading-5 text-brand-100/75">{L(x.d)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* المعايير السعودية */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="text-[11px] font-bold uppercase tracking-widest text-gold-600">{en ? 'Local standards' : 'المعايير المحلية'}</div>
        <h2 className="mt-1 text-2xl font-extrabold text-brand-900">{en ? 'Built for Saudi and Gulf markets, not adapted from abroad' : 'مبنية للسوق السعودي والخليجي، لا معرّبة عن سوق آخر'}</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STANDARDS.map((s) => (
            <div key={s.t.ar} className="card p-5">
              <div className="text-sm font-extrabold text-slate-900">{L(s.t)}</div>
              <p className="mt-1.5 text-[11px] leading-6 text-slate-500">{L(s.d)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* دعوة أخيرة */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="relative overflow-hidden rounded-2xl border border-brand-900/10 bg-white p-8 shadow-soft">
          <div className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b from-gold-500 to-brand-700" aria-hidden />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-xl font-extrabold text-brand-900">{en ? 'Know your value and your decision before you negotiate' : 'اعرف قيمتك وقرارك قبل أن تتفاوض'}</h2>
              <p className="mt-1.5 text-sm leading-7 text-slate-600">
                {en
                  ? 'The valuation takes minutes. Documents and follow-ups come after the preliminary result — your answers are saved and you resume exactly where you stopped.'
                  : 'التقييم يستغرق دقائق. المستندات والأسئلة الإضافية تأتي بعد النتيجة المبدئية — إجاباتك محفوظة وتكمل من حيث توقفت.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/valuation" className="btn-primary">{en ? 'Start valuation' : 'ابدأ التقييم'}</Link>
              <Link href={session ? '/applications' : '/login'} className="btn-ghost">
                {session ? (en ? 'Workspace' : 'مساحة العمل') : en ? 'Sign in' : 'دخول'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-800 text-xs font-extrabold text-white">I</span>
              <span className="font-extrabold text-brand-900">InvestNow</span>
            </div>
            <p className="mt-2 text-[11px] leading-6 text-slate-500">
              {en ? 'Equity crowdfunding for companies at every stage and sector, with valuation and credit rating before listing.' : 'تمويل جماعي للشركات في كل المراحل والقطاعات، مع تقييم وتصنيف ائتماني قبل الطرح.'}
            </p>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{en ? 'Platform' : 'المنصة'}</div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              <li><Link href="/valuation" className="hover:text-brand-800">{en ? 'Valuation tool' : 'أداة التقييم'}</Link></li>
              <li><Link href="/valuation/methodology" className="hover:text-brand-800">{en ? 'Methodology' : 'المنهجية'}</Link></li>
              <li><Link href="/applications" className="hover:text-brand-800">{en ? 'Workspace' : 'مساحة العمل'}</Link></li>
            </ul>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{en ? 'Access' : 'الدخول'}</div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              <li><Link href="/login" className="hover:text-brand-800">{en ? 'Company / analyst' : 'شركة / محلل'}</Link></li>
              <li><Link href="/login" className="hover:text-brand-800">{en ? 'Reviewer / committee' : 'مراجع / لجنة'}</Link></li>
            </ul>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{en ? 'Regulatory note' : 'ملاحظة نظامية'}</div>
            <p className="mt-2 text-[10px] leading-5 text-slate-500">
              {en
                ? 'InvestNow prepares, values and rates listings. Subscription execution and client fund custody require authorisation from the Capital Market Authority.'
                : 'تُعدّ InvestNow الطروح وتقيّمها وتصنّفها. تنفيذ الاكتتاب وحفظ أموال العملاء يحتاجان ترخيصًا من هيئة السوق المالية.'}
            </p>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-[10px] text-slate-400">
          © {new Date().getFullYear()} InvestNow · {en ? 'All rights reserved' : 'جميع الحقوق محفوظة'}
        </div>
      </footer>
    </div>
  );
}

export const dynamic = 'force-dynamic';
