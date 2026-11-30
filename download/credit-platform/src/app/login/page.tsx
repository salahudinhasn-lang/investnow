'use client';

import { useState } from 'react';

export default function LoginPage() {
  const [email, setEmail] = useState('analyst@demo.sa');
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
    if (j.ok) location.href = '/';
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
          حسابات تجريبية (كلمة المرور <span className="num">demo1234</span>):
          <div className="num" dir="ltr">analyst@demo.sa · reviewer@demo.sa · committee@demo.sa · policy@demo.sa · auditor@demo.sa</div>
        </div>
      </div>
    </main>
  );
}
