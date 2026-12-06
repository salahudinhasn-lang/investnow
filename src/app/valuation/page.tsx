'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import bankJson from '../../../data/valuation_questions.json';
import enJson from '../../../data/valuation_en.json';
import { answersToInput, completeness, type Question, type QuestionBank } from '@/lib/valuation/answers';
import { runValuation } from '@/lib/valuation/engine';
import { useLocale } from '@/components/LocaleProvider';
import { LangToggle } from '@/components/LangToggle';

const bank = bankJson as unknown as QuestionBank;
const EN = enJson as { sections: Record<string, { title: string; description: string }>; questions: Record<string, string>; options: Record<string, string> };

const fmt = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);

const millions = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v / 1_000_000).toFixed(2)}M`);

function isAnswered(v: unknown) {
  return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
}

export default function ValuationWizard() {
  const { lang, t } = useLocale();
  const en = lang === 'en';
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [idx, setIdx] = useState(0);
  const [session, setSession] = useState<{ name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [restored, setRestored] = useState<{ at: string; count: number } | null>(null);

  // تهيئة القيم الافتراضية + استرجاع المسودة المحلية (حتى لو خرج المستخدم لتسجيل الدخول)
  useEffect(() => {
    const init: Record<string, unknown> = {};
    for (const s of bank.sections) for (const q of s.questions) if (q.default !== undefined) init[q.id] = q.default;
    init.sector = init.sector ?? 'software';
    init.country = init.country ?? 'SA';
    init.stage = init.stage ?? 'seed';
    init.stake = init.stake ?? 'minority';
    let draft: { answers?: Record<string, unknown>; idx?: number; at?: string } | null = null;
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('investnow.valuation.draft.v1') : null;
      draft = raw ? JSON.parse(raw) : null;
    } catch {
      draft = null;
    }
    if (draft?.answers && typeof draft.answers === 'object') {
      const merged = { ...init, ...draft.answers };
      setAnswers(merged);
      setIdx(Math.max(0, Math.min(Number(draft.idx ?? 0), bank.sections.length - 1)));
      setRestored({ at: draft.at ?? new Date().toISOString(), count: Object.values(merged).filter(isAnswered).length });
    } else {
      setAnswers(init);
    }
    setHydrated(true);
  }, []);

  // حفظ المسودة محليًا مع كل تغيير — لا تُفقد الإجابات عند الانتقال لتسجيل الدخول
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        'investnow.valuation.draft.v1',
        JSON.stringify({ answers, idx, at: new Date().toISOString() }),
      );
    } catch {
      /* التخزين ممتلئ أو محجوب — لا نعطّل الأداة */
    }
  }, [answers, idx, hydrated]);

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((j) => setSession(j.data ?? null)).catch(() => {});
  }, []);

  const total = useMemo(() => bank.sections.reduce((a, s) => a + s.questions.length, 0), []);
  const answeredCount = useMemo(() => Object.values(answers).filter(isAnswered).length, [answers]);
  const pct = completeness(answers, bank);
  const section = bank.sections[idx];

  const input = useMemo(() => answersToInput(answers, bank), [answers]);
  const result = useMemo(() => {
    try {
      return runValuation(input, { completeness: pct });
    } catch (e) {
      console.error(e);
      return null;
    }
  }, [input, pct]);

  const set = (id: string, value: unknown) => setAnswers((a) => ({ ...a, [id]: value }));
  const autoTried = useRef(false);

  const save = useCallback(async (auto = false) => {
    setSaving(true);
    setSaveError('');
    const res = await fetch('/api/valuation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, meta: { companyName: input.companyName, country: input.country, sector: input.sector, stage: input.stage } }),
    });
    const j = await res.json().catch(() => ({ ok: false }));
    setSaving(false);
    if (res.status === 401) {
      // لا نعرض خطأ فقط: ننقل للدخول ثم نعود تلقائيًا لإكمال الحفظ بنفس الإجابات
      setSaveError(t('wizard.loginNotice'));
      location.href = '/login?next=' + encodeURIComponent('/valuation?autosave=1');
      return;
    }
    if (j.ok) {
      try { window.localStorage.removeItem('investnow.valuation.draft.v1'); } catch {}
      location.href = `/valuation/${j.data.id}/verify`;
    } else setSaveError(j.error ?? (en ? 'Could not save' : 'تعذر الحفظ'));
    if (auto) autoTried.current = true;
  }, [answers, input.companyName, input.country, input.sector, input.stage, t, en]);

  // استكمال تلقائي بعد العودة من تسجيل الدخول: نفس الإجابات → حفظ → خطوة التحقق
  useEffect(() => {
    if (!hydrated || autoTried.current || !session || !restored) return;
    const wants = new URLSearchParams(window.location.search).get('autosave') === '1';
    if (!wants) return;
    autoTried.current = true;
    void save(true);
  }, [hydrated, session, restored, save]);

  const startOver = () => {
    try { window.localStorage.removeItem('investnow.valuation.draft.v1'); } catch {}
    const init: Record<string, unknown> = {};
    for (const s of bank.sections) for (const q of s.questions) if (q.default !== undefined) init[q.id] = q.default;
    init.sector = 'software'; init.country = 'SA'; init.stage = 'seed'; init.stake = 'minority';
    setAnswers(init);
    setIdx(0);
    setRestored(null);
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-brand-700 text-white grid place-items-center font-extrabold text-sm">I</span>
            <span className="font-extrabold text-brand-800">InvestNow</span>
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">{t('wizard.title')}</span>
          <div className="ms-auto flex items-center gap-2 text-sm">
            <LangToggle compact />
            {session ? (
              <Link href="/applications" className="btn-ghost !py-1">{t('nav.workspace')}</Link>
            ) : (
              <Link href="/login?next=/valuation" className="btn-ghost !py-1">{t('nav.login')}</Link>
            )}
          </div>
        </div>
        <div className="h-1 bg-slate-100">
          <div className="h-full bg-gradient-to-l from-brand-600 to-emerald-500 transition-all" style={{ width: `${Math.round(pct * 100)}%` }} />
        </div>
      </header>

      {restored && (
        <div className="max-w-7xl mx-auto px-4 pt-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm text-brand-800">
            <b>{t('wizard.restored')}</b>
            <span className="text-xs">— {restored.count} {en ? 'answers saved on this device' : 'إجابة محفوظة على هذا الجهاز'} ({new Date(restored.at).toLocaleString(en ? 'en-GB' : 'ar-SA')}). {t('wizard.restoredHint')}</span>
            <button className="ms-auto text-xs font-bold underline" onClick={startOver}>{t('wizard.startOver')}</button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-6 grid lg:grid-cols-[1fr_22rem] gap-6 items-start">
        {/* الأسئلة */}
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {bank.sections.map((s, i) => (
              <button
                key={s.id}
                onClick={() => { setIdx(i); setShowResult(false); }}
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  i === idx ? 'bg-brand-700 text-white border-brand-700' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'
                }`}
              >
                <span className="num me-1 opacity-70">{i + 1}</span>
                {en ? (EN.sections[s.id]?.title ?? s.title) : s.title}
              </button>
            ))}
          </div>

          <div className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">{en ? (EN.sections[section.id]?.title ?? section.title) : section.title}</h2>
                {section.description && <p className="text-sm text-slate-500 mt-1 leading-6">{en ? (EN.sections[section.id]?.description ?? section.description) : section.description}</p>}
              </div>
              <span className="badge bg-slate-100 text-slate-600 shrink-0">
                {section.questions.filter((q) => isAnswered(answers[q.id])).length}/{section.questions.length}
              </span>
            </div>

            <div className="mt-5 space-y-5">
              {section.questions.map((q) => (
                <div key={q.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <label className="text-sm font-bold text-slate-700" htmlFor={q.id}>
                      {en ? (EN.questions[q.id] ?? q.label) : q.label} {q.required && <span className="text-red-500">*</span>}
                    </label>
                    {q.unit && <span className="text-[11px] text-slate-400 font-semibold">{q.unit}</span>}
                  </div>
                  {q.help && !en && <p className="text-[11px] text-slate-400 mt-0.5 leading-5">{q.help}</p>}
                  <div className="mt-2">
                    <QuestionField q={q} value={answers[q.id]} en={en} onChange={(v) => set(q.id, v)} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <button className="btn-ghost" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>{t('wizard.prev')}</button>
              <span className="text-xs text-slate-400 font-semibold num">{Math.round(pct * 100)}% {en ? 'complete' : 'مكتمل'} · {answeredCount}/{total}</span>
              {idx < bank.sections.length - 1 ? (
                <button className="btn-primary" onClick={() => setIdx((i) => Math.min(bank.sections.length - 1, i + 1))}>{t('wizard.next')}</button>
              ) : (
                <button className="btn-primary" onClick={() => setShowResult(true)}>{t('wizard.finish')}</button>
              )}
            </div>
          </div>

          {(showResult || idx === bank.sections.length - 1) && result && (
            <ResultPanel result={result} answers={answers} session={!!session} saving={saving} error={saveError} onSave={save} />
          )}
        </div>

        {/* لوحة النتيجة الحيّة */}
        <aside className="lg:sticky lg:top-24 space-y-3">
          <div className="card p-5 bg-gradient-to-bl from-[#0b1b3a] to-[#1c3f8f] text-white border-0">
            <div className="text-xs font-semibold text-brand-200">{en ? 'Live valuation' : 'التقييم اللحظي'}</div>
            <div className="mt-1 text-3xl font-extrabold num">{millions(result?.valueMid)}</div>
            <div className="text-[11px] text-brand-100/80 mt-1 num">
              {millions(result?.valueLow)} — {millions(result?.valueHigh)} {t('common.sar')}
            </div>
            <div className="mt-4 h-2 rounded-full bg-white/15 relative overflow-hidden">
              <div className="absolute inset-y-0 start-[15%] end-[15%] bg-emerald-400/70" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-brand-200 text-[10px] font-semibold">{en ? 'Pre-money' : 'قبل الاستثمار'}</div>
                <div className="font-extrabold num">{millions(result?.preMoney)}</div>
              </div>
              <div>
                <div className="text-brand-200 text-[10px] font-semibold">{en ? 'Investor stake' : 'حصة المستثمر'}</div>
                <div className="font-extrabold num">{result?.investorStakePct != null ? `${(result.investorStakePct * 100).toFixed(1)}%` : '—'}</div>
              </div>
            </div>
            <div className="mt-4 text-[10px] text-brand-100/70 leading-5">
              {en ? 'An indicative range that widens as answers are missing. Not a certified valuation report.' : 'نطاق تقديري يتسع تلقائيًا كلما قلت الإجابات. ليس تقرير تقييم معتمدًا.'}
            </div>
          </div>

          <div className="card p-4">
            <div className="text-xs font-bold text-slate-600 mb-2">{en ? 'Method contribution' : 'مساهمة الأساليب'}</div>
            <div className="space-y-2">
              {(result?.methods ?? []).filter((m) => m.applied && m.weight > 0).map((m) => (
                <div key={m.key} className="text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-semibold">{m.label}</span>
                    <span className="num">{Math.round(m.weight * 100)}%</span>
                  </div>
                  <div className="h-1.5 rounded bg-slate-100 mt-1 overflow-hidden">
                    <div className="h-full bg-brand-500" style={{ width: `${Math.round(m.weight * 100)}%` }} />
                  </div>
                </div>
              ))}
              {(result?.methods ?? []).every((m) => m.weight === 0) && <div className="text-[11px] text-slate-400">{en ? 'Add revenue or scorecard factors to activate methods.' : 'أضف بيانات الإيراد أو العوامل لتفعيل الأساليب.'}</div>}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

function QuestionField({ q, value, en, onChange }: { q: Question; value: unknown; en: boolean; onChange: (v: unknown) => void }) {
  const opt = (label: string) => (en ? EN.options[label] ?? label : label);
  if (q.type === 'select') {
    return (
      <select id={q.id} className="select" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
        <option value="">{en ? '— select —' : '— اختر —'}</option>
        {(q.options ?? []).map((o) => <option key={o.value} value={o.value}>{opt(o.label)}</option>)}
      </select>
    );
  }
  if (q.type === 'boolean') {
    return (
      <div className="flex gap-2">
        <button type="button" className={value === true ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => onChange(true)}>{en ? 'Yes' : 'نعم'}</button>
        <button type="button" className={value === false ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => onChange(false)}>{en ? 'No' : 'لا'}</button>
      </div>
    );
  }
  if (q.type === 'scale') {
    const min = q.min ?? 1;
    const max = q.max ?? 5;
    return (
      <div className="flex gap-2 flex-wrap">
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`w-10 h-10 rounded-lg border font-bold num transition ${
              Number(value) === n ? 'bg-brand-700 text-white border-brand-700' : 'bg-white text-slate-600 border-slate-300 hover:border-brand-400'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === 'multiselect') {
    const arr = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="flex flex-wrap gap-2">
        {(q.options ?? []).map((o) => {
          const on = arr.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(on ? arr.filter((x) => x !== o.value) : [...arr, o.value])}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${on ? 'bg-brand-700 text-white border-brand-700' : 'bg-white text-slate-600 border-slate-300'}`}
            >
              {opt(o.label)}
            </button>
          );
        })}
      </div>
    );
  }
  const numeric = q.type === 'number' || q.type === 'percent' || q.type === 'currency';
  return (
    <div className="relative">
      <input
        id={q.id}
        className={`input ${numeric ? 'num' : ''} ${q.type === 'percent' ? 'pe-8' : ''}`}
        dir={numeric ? 'ltr' : 'rtl'}
        type={numeric ? 'number' : 'text'}
        min={q.min}
        max={q.max}
        step={q.step ?? (q.type === 'percent' ? 0.1 : 'any')}
        value={value === undefined || value === null ? '' : String(value)}
        onChange={(e) => onChange(numeric ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
      />
      {q.type === 'percent' && <span className="absolute end-3 top-2.5 text-slate-400 text-sm">%</span>}
    </div>
  );
}

function ResultPanel({
  result, answers, session, saving, error, onSave,
}: {
  result: ReturnType<typeof runValuation>;
  answers: Record<string, unknown>;
  session: boolean;
  saving: boolean;
  error: string;
  onSave: () => void;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-extrabold text-slate-800">نتيجة التقييم</h3>
        <span className="badge bg-emerald-100 text-emerald-700">تقدير استرشادي</span>
      </div>
      <div className="mt-4 grid sm:grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-[11px] text-slate-500 font-semibold">الحد الأدنى</div>
          <div className="font-extrabold text-slate-700 num">{millions(result.valueLow)}</div>
        </div>
        <div className="rounded-xl bg-brand-50 p-3 border border-brand-100">
          <div className="text-[11px] text-brand-600 font-semibold">القيمة المتوسطة</div>
          <div className="font-extrabold text-brand-800 num">{millions(result.valueMid)}</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-[11px] text-slate-500 font-semibold">الحد الأعلى</div>
          <div className="font-extrabold text-slate-700 num">{millions(result.valueHigh)}</div>
        </div>
      </div>

      <div className="mt-5 scroll-x">
        <table className="tbl">
          <thead><tr><th>الأسلوب</th><th>القيمة (ر.س)</th><th>الوزن</th><th>ملاحظات</th></tr></thead>
          <tbody>
            {result.methods.map((m) => (
              <tr key={m.key}>
                <td className="font-semibold">{m.label}</td>
                <td className="num">{m.applied && m.value !== null ? fmt(m.value) : 'غير مطبّق'}</td>
                <td className="num">{Math.round(m.weight * 100)}%</td>
                <td className="text-[11px] text-slate-500 leading-5">{m.notes.slice(0, 2).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-slate-200 p-3">
          <div className="text-[11px] text-slate-500 font-semibold">قبل / بعد الاستثمار</div>
          <div className="font-bold num text-slate-800">{fmt(result.preMoney)} / {fmt(result.postMoney)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <div className="text-[11px] text-slate-500 font-semibold">نسبة المستثمر / سعر السهم</div>
          <div className="font-bold num text-slate-800">
            {result.investorStakePct != null ? `${(result.investorStakePct * 100).toFixed(1)}%` : '—'}
            {result.sharePrice != null ? ` / ${fmt(result.sharePrice, 2)}` : ''}
          </div>
        </div>
      </div>

      {result.notes.length > 0 && (
        <ul className="mt-4 space-y-1 text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-3">
          {result.notes.map((n) => <li key={n}>• {n}</li>)}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap gap-2 items-center">
        {session ? (
          <button className="btn-primary" onClick={onSave} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'احفظ التقييم ومتابعة التحقق'}</button>
        ) : (
          <Link href={'/login?next=' + encodeURIComponent('/valuation?autosave=1')} className="btn-primary">سجّل الدخول وسنكمل الحفظ تلقائيًا</Link>
        )}
        <Link href="/valuation/methodology" className="btn-ghost">كيف حُسب؟</Link>
        <span className="text-[11px] text-slate-400">أجوبة محفوظة: {Object.values(answers).filter(isAnswered).length}</span>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-slate-500">
        بعد الحفظ ينتقل ملفك إلى خطوة <b>التحقق المستندي</b>: نطلب إثبات الأرقام والأجوبة، ثم أسئلة إضافية إن وُجدت، وبعدها يصدر القرار النهائي.
      </p>
      {error && <div className="mt-3 text-sm font-semibold text-red-600">{error}</div>}
      <p className="mt-4 text-[11px] text-slate-400 leading-5">{result.disclaimer}</p>
    </div>
  );
}

