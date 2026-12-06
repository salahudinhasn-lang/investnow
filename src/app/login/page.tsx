'use client';

import { useEffect, useState } from 'react';

export default function LoginPage() {
  const [next, setNext] = useState('/applications');
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('next');
    if (p && p.startsWith('/')) setNext(p);
  }, []);
  const [email, setEmail] = useState('accept@demo.sa');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const j = await res.json();
    setBusy(false);
    if (j.ok) location.href = next;
    else setError(j.error ?? 'تعذر الدخول');
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-md">
        <h1 className="text-xl font-extrabold text-brand-700 mb-1">منصة التصنيف الائتماني الشامل</h1>
        <p className="text-sm text-slate-500 mb-5">تسجيل الدخول — الأدوار: محلل / مراجع / لجنة ائتمان / مدير سياسة / مدقق</p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <span className="label">البريد الإلكتروني</span>
            <input className="input num" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <span className="label">كلمة المرور</span>
            <input className="input num" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <div className="text-red-600 text-sm font-semibold">{error}</div>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'دخول'}</button>
        </form>
        <div className="mt-5 text-xs text-slate-500 leading-6 border-t border-slate-100 pt-3">
          حسابات الديمو الثلاثة (كلمة المرور <span className="num">demo1234</span>):
          <div className="mt-1 space-y-1">
            <div className="num" dir="ltr">empty@demo.sa — حساب فارغ بلا طلبات</div>
            <div className="num" dir="ltr">accept@demo.sa — طلب ديمو بنتيجة قبول (DEMO-001)</div>
            <div className="num" dir="ltr">reject@demo.sa — طلب ديمو بنتيجة رفض (DEMO-002)</div>
          </div>
          <div className="mt-2">بقية الأدوار: <span className="num" dir="ltr">reviewer@ · committee@ · policy@ · auditor@demo.sa</span></div>
        </div>
      </div>
    </main>
  );
}
