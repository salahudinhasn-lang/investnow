import Link from 'next/link';
import policy from '../../../../data/valuation_policy.json';
import market from '../../../../data/valuation_market.json';

export const metadata = {
  title: 'منهجية التقييم | InvestNow',
  description: 'الأساليب الستة، أوزانها حسب المرحلة، ومعطيات السوق السعودي والخليجي داخل محرك التقييم.',
};

const METHODS = [
  {
    k: 'scorecard',
    t: 'بطاقة الأداء — Scorecard (Bill Payne)',
    f: 'القيمة = قيمة أساس حسب المرحلة × (1 + 0.5 × Σ وزن العامل × انحراف الدرجة عن المحايد)',
    d: 'سبعة عوامل: الفريق 30%، السوق 25%، المنتج 15%، المنافسة 10%، التسويق 10%، الحاجة للتمويل 5%، أخرى 5%. كل عامل يُقاس من 1 إلى 5 ويُقارن بمتوسط السوق.',
    lim: 'يعتمد على حكم المُقيِّم؛ لا يستخدم أي بيانات مالية فعلية.',
  },
  {
    k: 'berkus',
    t: 'طريقة Berkus',
    f: 'القيمة = سقف الدولة × متوسط العوامل الخمسة (0–1)',
    d: 'تقييم ما قبل الإيراد: فكرة سليمة، نموذج أولي، فريق إداري، علاقات استراتيجية، مبيعات أولية. السقف المعتاد عالميًا 2 مليون دولار؛ وفي السعودية يُستخدم سقف بالريال قابل للتحرير.',
    lim: 'مصممة لمرحلة الفكرة/البذرة فقط، وتُستبعد تلقائيًا في المراحل اللاحقة.',
  },
  {
    k: 'rfs',
    t: 'مجموع عوامل المخاطر — Risk Factor Summation',
    f: 'القيمة = قيمة أساس × (1 + مجموع المخاطر × 6%)',
    d: 'اثنا عشر عاملًا (الإدارة، المرحلة، التشريع، التصنيع، المبيعات، التسويق، المنافسة، التقنية، التقاضي، الدولية، السمعة، التمويل) كل منها من −2 إلى +2.',
    lim: 'حساسة لتقييم المخاطر؛ العوامل غير المجابة تُعامل كمحايدة.',
  },
  {
    k: 'vc',
    t: 'طريقة رأس المال الجريء — VC Method',
    f: 'قيمة ما بعد الاستثمار = قيمة الخروج ÷ (1 + معدل العائد المستهدف)^عدد السنوات',
    d: 'قيمة الخروج تُقدَّر من EBITDA المستقبلي × مضاعف الخروج، أو الإيراد المستقبلي × مضاعف الإيراد المعدَّل بجودة الإيراد، ويُؤخذ الأعلى عند وجود هامش مستهدف موجب. معدل الخصم 60% للفكرة، 42% للبذرة، 35% للنمو المبكر، 26% للنمو، 18% للناضجة.',
    lim: 'تحتاج إيرادًا أو EBITDA موجبًا وتقديرًا لمضاعف الخروج.',
  },
  {
    k: 'dcf',
    t: 'التدفقات النقدية المخصومة — DCF',
    f: 'EV = Σ FCFₜ/(1+WACC)ᵗ + القيمة النهائية/(1+WACC)⁷',
    d: 'توقعات سبع سنوات مع تلاشي النمو، وهامش EBITDA يبلغ الهدف في السنة الخامسة، وضريبة/زكاة حسب النظام المختار، وCAPEX ورأس مال عامل من القوائم الفعلية إن وُجدت. القيمة النهائية مزيج بين النمو الدائم ومضاعف خروج EBITDA. WACC = خالي المخاطر + بيتا×(علاوة السوق + علاوة الدولة) + علاوة المرحلة + علاوة الحجم، فعلاوة الدولة داخل القوس لتفادي عدّها مرتين.',
    lim: 'حساسة لافتراضات النمو والهامش؛ القيمة النهائية قد تشكل أغلب القيمة.',
  },
  {
    k: 'multiples',
    t: 'مضاعفات السوق — Multiples',
    f: 'EV = EBITDA × EV/EBITDA أو الإيراد × EV/Revenue (بمعامل قطاع)',
    d: 'نطاقات مضاعفات لكل قطاع في قاعدة السوق (16 قطاعًا، يستخدم المعالج 12 منها)، مستندة إلى السوق السعودي (تداول ونمو) وأقرب المراجع الخليجية، مع معامل تعديل لنمو القطاع.',
    lim: 'المضاعفات نطاقات مرجعية لا أسعار صفقات؛ قد تختلف عن صفقة بعينها.',
  },
];

const WEIGHTS = policy.weights as Record<string, Record<string, number>>;
const METHOD_LABELS = policy.methodLabels as Record<string, string>;
const MARKET = market as unknown as {
  countries: Record<string, { name: string; riskFreeRate: number; countryRiskPremium: number; corporateTax: number }>;
  sectors: Record<string, { label: string; evEbitda: { mid: number }; evRevenue: { mid: number } }>;
};

const stageLabel: Record<string, string> = { idea: 'فكرة', seed: 'بذرة', early: 'نمو مبكر', growth: 'نمو', mature: 'ناضجة' };

export default function MethodologyPage() {
  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/" className="font-extrabold text-brand-800">InvestNow</Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">المنهجية</span>
          <Link href="/valuation" className="btn-primary !py-1.5 ms-auto">ابدأ التقييم</Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-5">
        <div className="card p-6">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800">كيف نحسب التقييم؟</h1>
          <p className="mt-3 text-slate-600 leading-8">
            لا يوجد تقييم صحيح واحد لشركة خاصة. لذلك نحسب ستة أساليب مستقلة، ثم نرجّحها بأوزان تتغير حسب مرحلة
            الشركة، ونستبعد الأساليب التي لا تنطبق بياناتها، ثم نحوّل قيمة المنشأة إلى قيمة حقوق ملكية ونطبّق
            خصمي التسويق والسيطرة. النتيجة نطاق لا رقم واحد، ويتسع النطاق تلقائيًا كلما قلت الإجابات.
          </p>
          <div className="mt-4 grid sm:grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500 font-semibold">الأساليب</div><div className="text-xl font-extrabold num text-brand-700">6</div></div>
            <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500 font-semibold">القطاعات</div><div className="text-xl font-extrabold num text-brand-700">{Object.keys(MARKET.sectors).length}</div></div>
            <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500 font-semibold">الدول</div><div className="text-xl font-extrabold num text-brand-700">{Object.keys(MARKET.countries).length}</div></div>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-extrabold text-slate-800">أوزان الأساليب حسب المرحلة</h2>
          <p className="text-xs text-slate-500 mt-1">تُعاد الأوزان تطبيعيًا على الأساليب المتاحة فقط (مثلًا: شركة بلا إيراد تُستبعد منها DCF وVC والمضاعفات).</p>
          <div className="mt-3 scroll-x">
            <table className="tbl">
              <thead><tr><th>المرحلة</th>{Object.keys(METHOD_LABELS).map((k) => <th key={k}>{METHOD_LABELS[k]}</th>)}</tr></thead>
              <tbody>
                {Object.entries(WEIGHTS).map(([stage, w]) => (
                  <tr key={stage}>
                    <td className="font-bold">{stageLabel[stage] ?? stage}</td>
                    {Object.keys(METHOD_LABELS).map((k) => <td key={k} className="num">{Math.round((w[k] ?? 0) * 100)}%</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3">
          {METHODS.map((m) => (
            <div key={m.k} className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-extrabold text-slate-800">{m.t}</h3>
                <span className="badge bg-brand-50 text-brand-700">{METHOD_LABELS[m.k]}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-7">{m.d}</p>
              <div className="mt-3 rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600">
                <span className="font-bold">الصيغة: </span>
                <span className="num" dir="ltr">{m.f}</span>
              </div>
              <p className="mt-2 text-[11px] text-amber-700">حدود الأسلوب: {m.lim}</p>
            </div>
          ))}
        </div>

        <div className="card p-5">
          <h2 className="font-extrabold text-slate-800">معطيات السوق المستخدمة</h2>
          <p className="text-xs text-slate-500 mt-1">قيم مرجعية قابلة للتحرير من فريق المنصة عند تحديث السوق ({market.asOf}).</p>
          <div className="mt-3 grid md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-2">الدول</h3>
              <table className="tbl">
                <thead><tr><th>الدولة</th><th>خالي المخاطر</th><th>علاوة الدولة</th><th>ضريبة</th></tr></thead>
                <tbody>
                  {Object.values(MARKET.countries).map((c) => (
                    <tr key={c.name}>
                      <td className="font-semibold">{c.name}</td>
                      <td className="num">{(c.riskFreeRate * 100).toFixed(1)}%</td>
                      <td className="num">{(c.countryRiskPremium * 100).toFixed(1)}%</td>
                      <td className="num">{(c.corporateTax * 100).toFixed(0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-2">القطاعات (المضاعف الأوسط)</h3>
              <table className="tbl">
                <thead><tr><th>القطاع</th><th>EV/EBITDA</th><th>EV/Revenue</th></tr></thead>
                <tbody>
                  {Object.values(MARKET.sectors).map((s) => (
                    <tr key={s.label}>
                      <td className="font-semibold">{s.label}</td>
                      <td className="num">{s.evEbitda.mid}×</td>
                      <td className="num">{s.evRevenue.mid}×</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="card p-5 bg-amber-50 border-amber-200">
          <h2 className="font-extrabold text-amber-800">حدود الاستخدام</h2>
          <p className="mt-2 text-sm text-amber-900/90 leading-7">
            هذه الأداة تقدير استرشادي لأغراض التخطيط والتفاوض، وليست تقرير تقييم معتمدًا ولا نصيحة استثمارية.
            التقييم الرسمي للشركات يتطلب خبير تقييم مرخصًا وفق الأنظمة السعودية، وقد يتطلب اعتمادًا من جهة
            تمويلية أو تنظيمية. كما أن مضاعفات السوق نطاقات مرجعية لا أسعار صفقات فعلية.
          </p>
        </div>

        <div className="flex gap-2">
          <Link href="/valuation" className="btn-primary">ابدأ التقييم</Link>
          <Link href="/" className="btn-ghost">الصفحة الرئيسية</Link>
        </div>
      </main>
    </div>
  );
}

