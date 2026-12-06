'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import bankJson from '../../../data/valuation_questions.json';
import { answersToInput, completeness, type Question, type QuestionBank } from '@/lib/valuation/answers';
import { runValuation } from '@/lib/valuation/engine';

const bank = bankJson as unknown as QuestionBank;

const fmt = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);

const millions = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v / 1_000_000).toFixed(2)}M`);

function isAnswered(v: unknown) {
  return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
}

export default function ValuationWizard() {
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [idx, setIdx] = useState(0);
  const [session, setSession] = useState<{ name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showResult, setShowResult] = useState(false);

  // تهيئة القيم الافتراضية
  useEffect(() => {
    const init: Record<string, unknown> = {};
    for (const s of bank.sections) for (const q of s.questions) if (q.default !== undefined) init[q.id] = q.default;
    init.sector = init.sector ?? 'software';
    init.country = init.country ?? 'SA';
    init.stage = init.stage ?? 'seed';
    init.stake = init.stake ?? 'minority';
    setAnswers(init);
  }, []);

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

  const save = async () => {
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
      setSaveError('سجّل الدخول لحفظ التقييم — أو أكمله الآن وستبقى النتيجة معروضة.');
      return;
    }
    if (j.ok) location.href = `/valuation/${j.data.id}`;
    else setSaveError(j.error ?? 'تعذر الحفظ');
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-brand-700 text-white grid place-items-center font-extrabold text-sm">ف</span>
            <span className="font-extrabold text-brand-800">فِنومي</span>
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-bold text-slate-600">تقييم الشركة</span>
          <div className="ms-auto flex items-center gap-2 text-sm">
            {session ? (
              <Link href="/applications" className="btn-ghost !py-1">مساحة العمل</Link>
            ) : (
              <Link href="/login?next=/valuation" className="btn-ghost !py-1">دخول</Link>
            )}
          </div>
        </div>
        <div className="h-1 bg-slate-100">
          <div className="h-full bg-gradient-to-l from-brand-600 to-emerald-500 transition-all" style={{ width: `${Math.round(pct * 100)}%` }} />
        </div>
      </header>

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
                {s.title}
              </button>
            ))}
          </div>

          <div className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">{section.title}</h2>
                {section.description && <p className="text-sm text-slate-500 mt-1 leading-6">{section.description}</p>}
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
                      {q.label} {q.required && <span className="text-red-500">*</span>}
                    </label>
                    {q.unit && <span className="text-[11px] text-slate-400 font-semibold">{q.unit}</span>}
                  </div>
                  {q.help && <p className="text-[11px] text-slate-400 mt-0.5 leading-5">{q.help}</p>}
                  <div className="mt-2">
                    <QuestionField q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <button className="btn-ghost" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>السابق</button>
              <span className="text-xs text-slate-400 font-semibold num">{Math.round(pct * 100)}% مكتمل · {answeredCount}/{total}</span>
              {idx < bank.sections.length - 1 ? (
                <button className="btn-primary" onClick={() => setIdx((i) => Math.min(bank.sections.length - 1, i + 1))}>التالي</button>
              ) : (
                <button className="btn-primary" onClick={() => setShowResult(true)}>عرض النتيجة</button>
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
            <div className="text-xs font-semibold text-brand-200">التقييم اللحظي</div>
            <div className="mt-1 text-3xl font-extrabold num">{millions(result?.valueMid)}</div>
            <div className="text-[11px] text-brand-100/80 mt-1 num">
              {millions(result?.valueLow)} — {millions(result?.valueHigh)} ر.س
            </div>
            <div className="mt-4 h-2 rounded-full bg-white/15 relative overflow-hidden">
              <div className="absolute inset-y-0 start-[15%] end-[15%] bg-emerald-400/70" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-brand-200 text-[10px] font-semibold">قبل الاستثمار</div>
                <div className="font-extrabold num">{millions(result?.preMoney)}</div>
              </div>
              <div>
                <div className="text-brand-200 text-[10px] font-semibold">حصة المستثمر</div>
                <div className="font-extrabold num">{result?.investorStakePct != null ? `${(result.investorStakePct * 100).toFixed(1)}%` : '—'}</div>
              </div>
            </div>
            <div className="mt-4 text-[10px] text-brand-100/70 leading-5">
              نطاق تقديري يتسع تلقائيًا كلما قلت الإجابات. ليس تقرير تقييم معتمدًا.
            </div>
          </div>

          <div className="card p-4">
            <div className="text-xs font-bold text-slate-600 mb-2">مساهمة الأساليب</div>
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
              {(result?.methods ?? []).every((m) => m.weight === 0) && <div className="text-[11px] text-slate-400">أضف بيانات الإيراد أو العوامل لتفعيل الأساليب.</div>}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

function QuestionField({ q, value, onChange }: { q: Question; value: unknown; onChange: (v: unknown) => void }) {
  if (q.type === 'select') {
    return (
      <select id={q.id} className="select" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
        <option value="">— اختر —</option>
        {(q.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  if (q.type === 'boolean') {
    return (
      <div className="flex gap-2">
        <button type="button" className={value === true ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => onChange(true)}>نعم</button>
        <button type="button" className={value === false ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => onChange(false)}>لا</button>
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
              {o.label}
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
          <button className="btn-primary" onClick={onSave} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'احفظ التقييم'}</button>
        ) : (
          <Link href="/login?next=/valuation" className="btn-primary">سجّل الدخول للحفظ</Link>
        )}
        <Link href="/valuation/methodology" className="btn-ghost">كيف حُسب؟</Link>
        <span className="text-[11px] text-slate-400">أجوبة محفوظة: {Object.values(answers).filter(isAnswered).length}</span>
      </div>
      {error && <div className="mt-3 text-sm font-semibold text-red-600">{error}</div>}
      <p className="mt-4 text-[11px] text-slate-400 leading-5">{result.disclaimer}</p>
    </div>
  );
}
