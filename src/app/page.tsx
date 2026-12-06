import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'فِنومي | تقييم الشركات والتصنيف الائتماني',
  description:
    'منصة سعودية لتقييم الشركات بستة أساليب عالمية (Equidam-like) ومعطيات السوق الخليجي، مع تصنيف ائتماني كامل للشركات طالبة التمويل.',
};

const METHODS = [
  { t: 'بطاقة الأداء', s: 'Scorecard', d: 'مقارنة بعوامل الفريق والسوق والمنتج والمنافسة، بعيدة عن الأرقام المضخّمة.' },
  { t: 'طريقة Berkus', s: 'Berkus', d: 'تقييم ما قبل الإيراد على خمسة عوامل: الفكرة، النموذج، الفريق، العلاقات، المبيعات.' },
  { t: 'مجموع عوامل المخاطر', s: 'Risk Factor Summation', d: 'اثنا عشر عامل خطر قابلاً للقياس يعدّلون القيمة الأساس صعودًا وهبوطًا.' },
  { t: 'طريقة رأس المال الجريء', s: 'VC Method', d: 'قيمة الخروج المتوقعة مخصومة بمعدل العائد المستهدف للمستثمر الجريء.' },
  { t: 'التدفقات المخصومة', s: 'DCF', d: 'توقعات سبع سنوات مع WACC يضم علاوة الدولة والحجم والمرحلة، وقيمة نهائية بمضاعف خروج.' },
  { t: 'مضاعفات السوق', s: 'Multiples', d: 'EV/EBITDA وEV/Revenue من نطاقات السوق السعودي والخليجي لكل قطاع.' },
];

const STEPS = [
  { n: '01', t: 'أجب عن الأسئلة', d: 'حوالي 95 سؤالًا موزعة على تسعة محاور: الشركة، المنتج، السوق، الفريق، الجذب، المنافسة، المالية، التمويل، المخاطر.' },
  { n: '02', t: 'شاهد التقييم لحظيًا', d: 'كل إجابة تُحدّث القيمة فورًا: نطاق أدنى وأوسط وأعلى مع تفصيل مساهمة كل أسلوب.' },
  { n: '03', t: 'احفظ وشارك', d: 'احفظ التقييم في حسابك، شارك رابطه مع مستثمر أو مصرف، وعُد إليه لاحقًا.' },
  { n: '04', t: 'انتقل للتصنيف الائتماني', d: 'إن كان هدفك تمويلًا، أكمل بطلب تصنيف ائتماني كامل بالمستندات والبوابات ولوحة القرار.' },
];

const SAUDI = [
  { t: 'مضاعفات تداول ونمو', d: 'نطاقات EV/EBITDA وEV/Revenue لكل قطاع، لا متوسطات أمريكية.' },
  { t: 'علاوة مخاطر الدولة', d: 'لكل دولة خليجية علاوة مخاطر وسعر خالٍ من المخاطر خاص بها داخل WACC.' },
  { t: 'الزكاة والضريبة', d: 'معدلات الزكاة والضريبة على الشركات مؤثرة في التدفقات النقدية بعد الضريبة.' },
  { t: 'خصم التسويق والسيطرة', d: 'DLOM وDLOC على حصة الأقلية — الفرق بين قيمة الشركة وقيمة سهمك فعليًا.' },
];

const FAQ = [
  { q: 'هل هذا تقرير تقييم معتمد؟', a: 'لا. المنصة أداة تقدير استرشادية تعتمد منهجيات عالمية ومعطيات سوقية، والتقرير الرسمي يتطلب خبير تقييم مرخصًا وفق الأنظمة السعودية. نعرض لك النطاق والمنطق لتتفاوض بثقة.' },
  { q: 'ما الفرق بين هذه الأداة وبين التصنيف الائتماني؟', a: 'التقييم يجيب: كم تساوي شركتي اليوم؟ التصنيف الائتماني يجيب: ما قدرة الشركة على السداد وما قرار التمويل؟ الأول للمستثمر والثاني للممول.' },
  { q: 'هل أحتاج حسابًا؟', a: 'لا لحساب التقييم — يمكنك البدء ومشاهدة النتيجة مباشرة. الحساب مطلوب لحفظ التقييمات ومشاركتها وللدخول إلى مساحة التصنيف الائتماني.' },
  { q: 'ما دقة النتائج؟', a: 'التقييم ليس رقمًا واحدًا بل نطاق. كلما اكتملت الإجابات ضاق النطاق. النطاق يتسع تلقائيًا إذا كانت الأجوبة أقل من 70% من بنك الأسئلة.' },
  { q: 'هل تصلح لشركة ما قبل الإيراد؟', a: 'نعم. لمرحلة الفكرة والبذرة تُستخدم Berkus وبطاقة الأداء ومجموع عوامل المخاطر، وتُستبعد أساليب الإيراد تلقائيًا.' },
];

export default function LandingPage() {
  return (
    <div className="bg-[#f6f8fc]">
      {/* شريط علوي */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-brand-700 text-white grid place-items-center font-extrabold">ف</span>
            <span className="font-extrabold text-brand-800 text-lg">فِنومي</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold text-slate-600">
            <a className="px-3 py-2 rounded-lg hover:bg-slate-100" href="#how">كيف يعمل</a>
            <a className="px-3 py-2 rounded-lg hover:bg-slate-100" href="#methods">الأساليب</a>
            <a className="px-3 py-2 rounded-lg hover:bg-slate-100" href="#saudi">السوق السعودي</a>
            <Link className="px-3 py-2 rounded-lg hover:bg-slate-100" href="/valuation/methodology">المنهجية</Link>
            <a className="px-3 py-2 rounded-lg hover:bg-slate-100" href="#faq">الأسئلة الشائعة</a>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Link href="/login" className="btn-ghost">دخول</Link>
            <Link href="/valuation" className="btn-primary">ابدأ التقييم</Link>
          </div>
        </div>
      </header>

      {/* الواجهة الرئيسية */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-bl from-[#0b1b3a] via-[#122c5e] to-[#1f4ed6]" />
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative max-w-7xl mx-auto px-4 py-16 md:py-24 grid lg:grid-cols-2 gap-10 items-center">
          <div className="text-white">
            <span className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-3 py-1 text-xs font-semibold text-brand-100">
              تقييم بستة أساليب عالمية · معطيات سعودية وخليجية
            </span>
            <h1 className="mt-5 text-3xl md:text-5xl font-extrabold leading-[1.25]">
              اعرف قيمة شركتك
              <span className="block text-brand-200">قبل أن يسألك المستثمر</span>
            </h1>
            <p className="mt-5 text-slate-200/90 text-base md:text-lg leading-8 max-w-xl">
              أداة تقييم مالي للشركات السعودية والخليجية — من الفكرة إلى النمو — تحسب القيمة بستة أساليب
              (بطاقة الأداء، Berkus، مجموع المخاطر، VC، DCF، مضاعفات السوق) وتجمعها بوزن يناسب مرحلتك،
              ثم تعرض نطاقًا واضحًا ونسبة المستثمر وسعر السهم.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/valuation" className="btn !bg-white !text-brand-800 hover:!bg-brand-50 !px-6 !py-3 !text-base">
                ابدأ التقييم مجانًا
              </Link>
              <Link href="/login" className="btn border border-white/30 text-white hover:bg-white/10 !px-6 !py-3 !text-base">
                دخول المنصة
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4 max-w-md text-center">
              {[
                ['6', 'أساليب تقييم'],
                ['95', 'سؤالًا في 9 محاور'],
                ['16', 'قطاعًا خليجيًا'],
              ].map(([v, l]) => (
                <div key={l} className="bg-white/5 border border-white/10 rounded-xl py-3">
                  <div className="text-2xl font-extrabold text-white num">{v}</div>
                  <div className="text-[11px] text-brand-100/80 font-semibold">{l}</div>
                </div>
              ))}
            </div>
          </div>

          {/* بطاقة معاينة */}
          <div className="relative">
            <div className="bg-white rounded-2xl shadow-2xl p-5 md:p-6 border border-white/50">
              <div className="flex items-center justify-between">
                <div className="text-sm text-slate-500 font-semibold">تقييم شركة — مثال</div>
                <span className="badge bg-emerald-100 text-emerald-700">نطاق</span>
              </div>
              <div className="mt-4">
                <div className="text-xs text-slate-500 font-semibold">القيمة السوقية التقديرية</div>
                <div className="text-3xl md:text-4xl font-extrabold text-brand-800 num mt-1">12.4 – 18.9 مليون</div>
                <div className="text-xs text-slate-400 mt-1">ريال سعودي · حصة أقلية بعد خصم التسويق</div>
              </div>
              <div className="mt-5 h-3 rounded-full bg-slate-100 overflow-hidden relative">
                <div className="absolute inset-y-0 start-[22%] end-[18%] bg-gradient-to-l from-brand-600 to-brand-400" />
                <div className="absolute inset-y-[-4px] start-[52%] w-[3px] bg-slate-800" />
              </div>
              <div className="mt-5 space-y-2">
                {[
                  ['التدفقات المخصومة (DCF)', '45%', 'w-[45%]'],
                  ['مضاعفات السوق', '34%', 'w-[34%]'],
                  ['طريقة VC', '21%', 'w-[21%]'],
                ].map(([t, v, w]) => (
                  <div key={t} className="flex items-center gap-3 text-xs">
                    <span className="w-40 text-slate-600 font-semibold">{t}</span>
                    <span className="flex-1 h-2 rounded bg-slate-100 overflow-hidden">
                      <span className={`block h-full bg-brand-500 ${w}`} />
                    </span>
                    <span className="num text-slate-500 w-10 text-left">{v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-center">
                <div>
                  <div className="text-[11px] text-slate-500 font-semibold">قبل الاستثمار</div>
                  <div className="font-extrabold text-slate-800 num">15.2M</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 font-semibold">حصة المستثمر مقابل 3M</div>
                  <div className="font-extrabold text-slate-800 num">16.5%</div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -start-4 bg-white rounded-xl shadow-lg border border-slate-100 px-4 py-3 text-xs font-semibold text-slate-600">
              معطيات: تداول · نمو · Damodaran
            </div>
          </div>
        </div>
      </section>

      {/* كيف يعمل */}
      <section id="how" className="max-w-7xl mx-auto px-4 py-16">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-800">كيف يعمل التقييم؟</h2>
          <p className="mt-3 text-slate-500 leading-7">أربع خطوات من الأرقام إلى نطاق تقييم قابل للتفاوض مع المستثمر أو الممول.</p>
        </div>
        <div className="mt-10 grid md:grid-cols-4 gap-4">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-5">
              <div className="text-brand-300 font-extrabold text-2xl num">{s.n}</div>
              <h3 className="mt-2 font-bold text-slate-800">{s.t}</h3>
              <p className="mt-1 text-sm text-slate-500 leading-6">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* الأساليب */}
      <section id="methods" className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-2xl md:text-3xl font-extrabold text-slate-800">ستة أساليب، لا رقم واحد</h2>
              <p className="mt-3 text-slate-500 leading-7">
                لا يوجد تقييم صحيح واحد لشركة خاصة. نجمع الأساليب المتاحة بوزن يناسب المرحلة، ونستبعد تلقائيًا ما لا
                تنطبق عليه بياناتك — مثل أساليب الإيراد لشركة ما قبل الإيراد.
              </p>
            </div>
            <Link href="/valuation/methodology" className="btn-ghost">اقرأ المنهجية كاملة</Link>
          </div>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {METHODS.map((m) => (
              <div key={m.s} className="card p-5 hover:shadow-md transition">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">{m.t}</h3>
                  <span className="text-[10px] font-bold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">{m.s}</span>
                </div>
                <p className="mt-2 text-sm text-slate-500 leading-6">{m.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* السوق السعودي */}
      <section id="saudi" className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">مصمّم للسوق السعودي والخليجي</span>
            <h2 className="mt-4 text-2xl md:text-3xl font-extrabold text-slate-800 leading-snug">
              ليس نسخة مترجمة من أدوات وادي السيليكون
            </h2>
            <p className="mt-3 text-slate-500 leading-8">
              التقييم في الرياض يختلف عن سان فرانسيسكو: علاوة مخاطر الدولة، تكلفة رأس المال، الزكاة، مضاعفات تداول
              والسوق الموازي «نمو»، وخصومات السيولة في شركة عائلية. كل هذه المعطيات داخل المحرك، وقابلة للتحرير
              من فريق المنصة عند تحديث السوق.
            </p>
            <div className="mt-6 grid sm:grid-cols-2 gap-3">
              {SAUDI.map((x) => (
                <div key={x.t} className="card p-4">
                  <div className="font-bold text-slate-700 text-sm">{x.t}</div>
                  <div className="text-xs text-slate-500 mt-1 leading-6">{x.d}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="card p-6">
            <h3 className="font-bold text-slate-800">ماذا تحصل عليه في نهاية التقييم؟</h3>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              {[
                'نطاق قيمة (أدنى/أوسط/أعلى) بالريال السعودي مع نسبة الثقة بحسب اكتمال الأجوبة',
                'قيمة كل أسلوب على حدة ووزنه في النتيجة النهائية',
                'قيمة المنشأة ثم قيمة حقوق الملكية بعد النقد والدين',
                'تأثير خصم التسويق (DLOM) وخصم السيطرة (DLOC) على حصتك',
                'قبل وبعد الاستثمار، ونسبة المستثمر مقابل المبلغ المطلوب، وسعر السهم',
                'حفظ التقييم ومشاركته برابط، ثم مقارنته بتقييمات لاحقة',
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="mt-1 w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 grid place-items-center text-[10px] font-bold shrink-0">✓</span>
                  <span className="leading-6">{t}</span>
                </li>
              ))}
            </ul>
            <Link href="/valuation" className="btn-primary w-full mt-6">احسب تقييم شركتي الآن</Link>
          </div>
        </div>
      </section>

      {/* الأسئلة الشائعة */}
      <section id="faq" className="bg-white border-y border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-16">
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-800 text-center">أسئلة شائعة</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="card p-4 group">
                <summary className="font-bold text-slate-700 cursor-pointer list-none flex items-center justify-between">
                  {f.q}
                  <span className="text-brand-600 group-open:rotate-45 transition">+</span>
                </summary>
                <p className="mt-3 text-sm text-slate-500 leading-7">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* دعوة أخيرة */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-gradient-to-l from-brand-800 to-brand-600 text-white p-8 md:p-12 flex flex-col md:flex-row items-center gap-6 justify-between">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold">قيمة شركتك تبدأ بجواب صادق على 95 سؤالًا</h2>
            <p className="mt-2 text-brand-100">لا تسجيل، لا بطاقة، ولا رسوم — النتيجة تظهر أثناء الإجابة.</p>
          </div>
          <div className="flex gap-3">
            <Link href="/valuation" className="btn !bg-white !text-brand-800 hover:!bg-brand-50 !px-6 !py-3">ابدأ الآن</Link>
            <Link href="/login" className="btn border border-white/40 text-white hover:bg-white/10 !px-6 !py-3">دخول المنصة</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-8 flex flex-col md:flex-row gap-4 justify-between text-xs text-slate-500">
          <div>
            <div className="font-extrabold text-brand-800 text-sm">فِنومي — تقييم وتصنيف</div>
            <p className="mt-2 max-w-lg leading-6">
              أداة تقدير استرشادية تعتمد منهجيات تقييم عالمية ومعطيات السوق السعودي والخليجي. النتائج ليست تقرير
              تقييم معتمدًا ولا نصيحة استثمارية.
            </p>
          </div>
          <div className="flex gap-6">
            <Link href="/valuation" className="hover:text-brand-700">التقييم</Link>
            <Link href="/valuation/methodology" className="hover:text-brand-700">المنهجية</Link>
            <Link href="/login" className="hover:text-brand-700">دخول</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
