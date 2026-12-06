'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';
import { LangToggle } from '@/components/LangToggle';

export default function LoginPage() {
  const { lang, t } = useLocale();
  const en = lang === 'en';
  const [next, setNext] = useState('/applications');
  const [email, setEmail] = useState('accept@demo.sa');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('next');
    if (p && p.startsWith('/')) setNext(p);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const j = await res.json().catch(() => ({ ok: false }));
    setBusy(false);
    if (j.ok) location.href = next;
    else setError(j.error ?? (en ? 'Sign-in failed' : 'تعذر الدخول'));
  };

  return (
    <main className="grid min-h-screen bg-sand-50 lg:grid-cols-2">
      {/* الجانب التعريفي */}
      <section className="relative hidden overflow-hidden bg-brand-900 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pattern-geo absolute inset-0 opacity-40" aria-hidden />
        <div className="relative">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-sm font-extrabold">I</span>
            <span className="text-lg font-extrabold">InvestNow</span>
          </Link>
          <h1 className="mt-12 max-w-sm text-3xl font-extrabold leading-[1.35]">
            {en ? 'One file. One standard. One decision.' : 'ملف واحد. معيار واحد. قرار واحد.'}
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-7 text-brand-100/85">
            {en
              ? 'Sign in to continue your valuation, upload verification documents, and issue the final decision report.'
              : 'سجّل الدخول لتكمل تقييمك، وترفع مستندات التحقق، وتصدر تقرير القرار النهائي.'}
          </p>
          <ul className="mt-8 space-y-3 text-[13px] text-brand-100/90">
            {(en
              ? ['Your answers are kept on this device until you save', 'Every required figure needs a document', 'The final decision is only issued after verification closes']
              : ['إجاباتك محفوظة على هذا الجهاز حتى تحفظها', 'كل رقم جوهري يحتاج مستندًا', 'القرار النهائي لا يصدر إلا بعد إغلاق التحقق']
            ).map((x) => (
              <li key={x} className="flex gap-2"><span className="text-gold-300">✓</span>{x}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-[10px] leading-5 text-brand-100/60">
          {en
            ? 'Listing and subscription require authorisation from the Capital Market Authority.'
            : 'الطرح والاكتتاب يحتاجان ترخيصًا من هيئة السوق المالية.'}
        </p>
      </section>

      {/* النموذج */}
      <section className="flex items-center justify-center p-5">
        <div className="w-full max-w-md">
          <div className="mb-5 flex items-center justify-between">
            <Link href="/" className="text-sm font-bold text-brand-800 lg:hidden">InvestNow</Link>
            <div className="ms-auto"><LangToggle compact /></div>
          </div>
          <div className="card p-6">
            <h2 className="text-xl font-extrabold text-brand-900">{en ? 'Sign in' : 'دخول المنصة'}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {en ? 'Company, analyst, reviewer, credit committee, policy or audit.' : 'شركة / محلل / مراجع / لجنة ائتمان / سياسة / تدقيق.'}
            </p>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <div>
                <span className="label">{en ? 'Email' : 'البريد الإلكتروني'}</span>
                <input className="input num" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
              </div>
              <div>
                <span className="label">{en ? 'Password' : 'كلمة المرور'}</span>
                <input className="input num" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </div>
              {error && <div className="text-sm font-semibold text-red-600">{error}</div>}
              <button className="btn-primary w-full" disabled={busy}>
                {busy ? (en ? 'Signing in…' : 'جارٍ الدخول…') : en ? 'Sign in' : 'دخول'}
              </button>
            </form>
            {next.startsWith('/valuation') && (
              <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-[11px] leading-5 text-brand-800">
                {en ? 'Your draft will be restored and saved automatically after sign-in.' : 'ستُسترجع مسودتك وتُحفظ تلقائيًا بعد الدخول — لن تبدأ من جديد.'}
              </div>
            )}
          </div>

          <div className="mt-4 text-[11px] leading-6 text-slate-500">
            <div className="font-bold text-slate-600">{en ? 'Demo accounts' : 'حسابات الديمو'} · <span className="num">demo1234</span></div>
            <div className="mt-1 space-y-0.5 num" dir="ltr">
              <div>accept@demo.sa — {en ? 'accepted file (DEMO-001)' : 'طلب بنتيجة قبول (DEMO-001)'}</div>
              <div>reject@demo.sa — {en ? 'rejected file (DEMO-002)' : 'طلب بنتيجة رفض (DEMO-002)'}</div>
              <div>empty@demo.sa — {en ? 'empty account' : 'حساب فارغ'}</div>
              <div className="text-slate-400">reviewer@ · committee@ · policy@ · auditor@demo.sa</div>
            </div>
          </div>
          <div className="mt-4 text-center">
            <Link href={next.startsWith('/') ? next : '/applications'} className="text-xs font-semibold text-slate-400 hover:text-brand-700">
              {en ? 'Continue without signing in' : 'متابعة بدون تسجيل دخول'}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
