'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';
import { LangToggle } from '@/components/LangToggle';
import type { DecisionOut, ExtraQuestion, VerificationItem, VerificationState } from '@/lib/valuation/verify';

type Doc = { id: string; itemKey: string; name: string; mime: string; size: number; createdAt: string };

export type VerifyPayload = {
  status: string;
  finalDecision: string | null;
  items: VerificationItem[];
  extras: ExtraQuestion[];
  state: VerificationState;
  decision: DecisionOut;
  documents: Doc[];
  valuationId: string;
  companyName: string;
  valueMid: number;
  fundingScore: number | null;
  canEdit: boolean;
};

const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;
const statusEn = (s: string) => (s === 'نهائي' ? 'Final' : s === 'قيد التحقق' ? 'Under verification' : s === 'مبدئي' ? 'Preliminary' : s);
const millions = (v: number) => `${(v / 1_000_000).toFixed(2)}M`;

const LEVEL_STYLE: Record<string, string> = {
  'قبول مبدئي': 'bg-sky-50 text-sky-800 border-sky-200',
  'قبول مبدئي مشروط': 'bg-amber-50 text-amber-800 border-amber-200',
  'قبول بشروط': 'bg-amber-50 text-amber-900 border-amber-300',
  'قبول نهائي': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'مرفوض': 'bg-red-50 text-red-800 border-red-200',
};

export function VerifyWorkspace(props: VerifyPayload) {
  const { lang, t } = useLocale();
  const en = lang === 'en';
  const [data, setData] = useState<VerifyPayload>(props);
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState<Record<string, string>>({});
  const [extraDraft, setExtraDraft] = useState<Record<string, string>>(props.state.extras ?? {});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const verifiedCount = data.items.filter((i) => data.state.items[i.key]?.verified).length;
  const requiredCount = data.items.filter((i) => i.required).length;
  const extrasAnswered = data.extras.filter((e) => (extraDraft[e.key] ?? '').trim()).length;
  const totalUnits = data.items.length + data.extras.length;
  const doneUnits = verifiedCount + (en ? extrasAnswered : extrasAnswered);
  const pct = totalUnits ? Math.round((doneUnits / totalUnits) * 100) : 0;

  const docsByItem = useMemo(() => {
    const m: Record<string, Doc[]> = {};
    for (const d of data.documents) (m[d.itemKey] ??= []).push(d);
    return m;
  }, [data.documents]);

  const post = async (body: Record<string, unknown>, tag: string) => {
    setBusy(tag);
    setError('');
    const res = await fetch(`/api/valuation/${data.valuationId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({ ok: false }));
    setBusy('');
    if (!res.ok || !j.ok) {
      setError(j.error ?? (en ? 'The request failed' : 'تعذر تنفيذ الطلب'));
      return null;
    }
    setData(j.data);
    return j.data as VerifyPayload;
  };

  const upload = async (itemKey: string, file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setError(en ? 'File exceeds 3 MB' : 'حجم الملف يتجاوز 3 ميجابايت');
      return;
    }
    const b64 = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
      fr.onerror = () => reject(new Error('read'));
      fr.readAsDataURL(file);
    });
    await post({ action: 'document', itemKey, name: file.name, mime: file.type, dataBase64: b64 }, `up-${itemKey}`);
  };

  const decisionStyle = LEVEL_STYLE[data.decision.level] ?? 'bg-slate-50 text-slate-700 border-slate-200';

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-sm font-extrabold text-white">I</span>
            <span className="font-extrabold text-brand-800">InvestNow</span>
          </Link>
          <span className="text-slate-300">/</span>
          <Link href={`/valuation/${data.valuationId}`} className="text-sm font-bold text-slate-600 hover:text-brand-700">
            {t('verify.title')}
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <LangToggle compact />
            <Link href={`/valuation/${data.valuationId}`} className="btn-ghost !py-1.5 text-xs">
              {en ? 'Valuation file' : 'ملف التقييم'}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        <section className="card overflow-hidden">
          <div className="grid gap-4 p-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <div className="text-xs font-bold text-brand-600">{data.valuationId.slice(-8).toUpperCase()}</div>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{data.companyName}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{t('verify.sub')}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-center">
              <div className="text-[11px] font-semibold text-slate-500">{en ? 'Verification progress' : 'تقدّم التحقق'}</div>
              <div className="mt-1"><span className="num text-3xl font-extrabold text-brand-800">{pct}%</span></div>
              <div className="mt-1 text-[11px] text-slate-500">
                <span className="num">{verifiedCount}/{requiredCount}</span> {en ? 'required' : 'إلزامي'} · <span className="num">{extrasAnswered}/{data.extras.length}</span> {en ? 'follow-ups' : 'إضافي'}
              </div>
            </div>
          </div>
          <div className="h-1.5 bg-slate-100">
            <div className="h-full bg-gradient-to-l from-brand-600 to-emerald-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="grid gap-3 border-t border-slate-100 bg-white p-4 sm:grid-cols-3">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">{t('decision.valuation')}</div>
              <div className="text-lg font-extrabold text-slate-800"><span className="num">{millions(data.valueMid)}</span> {t('common.sar')}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">{t('decision.score')}</div>
              <div className="text-lg font-extrabold text-slate-800"><span className="num">{data.fundingScore != null ? `${data.fundingScore.toFixed(1)} / 10` : '—'}</span></div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">{t('common.status')}</div>
              <div className="text-lg font-extrabold text-slate-800">{en ? statusEn(data.status) : data.status}</div>
            </div>
          </div>
        </section>

        {!data.canEdit && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">{t('verify.readonly')}</div>
        )}

        <section className={`rounded-xl border p-5 ${decisionStyle}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide opacity-70">
                {data.decision.ready ? t('decision.final') : t('decision.preliminary')}
              </div>
              <div className="text-xl font-extrabold">{en ? data.decision.levelEn : data.decision.level}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/valuation/${data.valuationId}/report`} className="btn bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 !py-1.5 text-xs">
                {t('verify.report')}
              </Link>
              {data.canEdit && data.decision.ready && data.status !== 'نهائي' && (
                <button
                  className="btn bg-slate-900 text-white hover:bg-slate-800 !py-1.5 text-xs"
                  disabled={busy === 'final'}
                  onClick={() => post({ action: 'finalize' }, 'final')}
                >
                  {busy === 'final' ? '…' : t('verify.finalize')}
                </button>
              )}
            </div>
          </div>
          <div className="mt-3 text-[11px] font-bold uppercase tracking-wide opacity-70">{t('decision.reasons')}</div>
          <ul className="mt-1 space-y-1 text-sm leading-6">
            {(en ? data.decision.reasonsEn : data.decision.reasons).map((r) => (
              <li key={r}>· {r}</li>
            ))}
          </ul>
          {data.finalDecision && (
            <div className="mt-2 text-xs opacity-80">
              {t('decision.verifiedAt')}: <span className="num">{new Date().toLocaleDateString(en ? 'en-GB' : 'ar-SA')}</span> · {data.finalDecision}
            </div>
          )}
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}

        <section className="card p-5">
          <h2 className="font-extrabold text-slate-900">{t('verify.checklist')}</h2>
          <p className="mt-1 text-xs text-slate-500">{t('verify.max')}</p>
          <div className="mt-4 space-y-3">
            {data.items.map((it) => {
              const st = data.state.items[it.key] ?? {};
              const docs = docsByItem[it.key] ?? [];
              const rejected = !!st.rejected;
              return (
                <div key={it.key} className={`rounded-xl border p-4 ${st.verified ? 'border-emerald-200 bg-emerald-50/40' : rejected ? 'border-red-200 bg-red-50/40' : 'border-slate-200 bg-white'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-800">{en ? it.labelEn : it.label}</span>
                        <span className={`badge ${it.required ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>
                          {it.required ? (en ? 'required' : 'إلزامي') : en ? 'optional' : 'اختياري'}
                        </span>
                        <span className="badge bg-brand-50 text-brand-700">{en ? it.categoryEn : it.category}</span>
                        {st.verified && <span className="badge bg-emerald-600 text-white">{t('verify.verified')}</span>}
                        {rejected && <span className="badge bg-red-600 text-white">{t('verify.rejected')}</span>}
                        {!st.verified && !rejected && <span className="badge bg-amber-100 text-amber-800">{t('verify.pending')}</span>}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{en ? it.hintEn : it.hint}</p>
                      {docs.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {docs.map((d) => (
                            <li key={d.id} className="flex items-center gap-2 text-[11px] text-slate-600">
                              <span className="text-brand-600">▤</span>
                              <span className="max-w-[22rem] truncate">{d.name}</span>
                              <span className="num text-slate-400">{fmtMB(d.size)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {data.canEdit && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <input
                          ref={(el) => {
                            inputs.current[it.key] = el;
                          }}
                          type="file"
                          className="hidden"
                          accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv,.docx"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void upload(it.key, f);
                            e.target.value = '';
                          }}
                        />
                        <button className="btn-ghost !py-1.5 text-xs" disabled={busy === `up-${it.key}`} onClick={() => inputs.current[it.key]?.click()}>
                          {busy === `up-${it.key}` ? '…' : t('verify.upload')}
                        </button>
                        <button
                          className="btn bg-emerald-600 text-white hover:bg-emerald-700 !py-1.5 text-xs"
                          disabled={!st.docId || busy === `v-${it.key}`}
                          onClick={() => post({ action: 'verify', itemKey: it.key, verified: true }, `v-${it.key}`)}
                          title={!st.docId ? (en ? 'Upload a document first' : 'ارفع المستند أولًا') : undefined}
                        >
                          {t('verify.confirm')}
                        </button>
                        <input
                          className="input !w-32 !py-1 !text-[11px]"
                          placeholder={en ? 'reason' : 'السبب'}
                          value={note[it.key] ?? ''}
                          onChange={(e) => setNote((n) => ({ ...n, [it.key]: e.target.value }))}
                        />
                        <button
                          className="btn bg-white border border-red-300 text-red-700 hover:bg-red-50 !py-1.5 text-xs"
                          disabled={!note[it.key] || busy === `r-${it.key}`}
                          onClick={() => post({ action: 'verify', itemKey: it.key, verified: false, note: note[it.key] }, `r-${it.key}`)}
                        >
                          {t('verify.reject')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {data.items.length === 0 && <div className="text-sm text-slate-500">{en ? 'No documents required for this file.' : 'لا توجد مستندات مطلوبة لهذا الملف.'}</div>}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-extrabold text-slate-900">{t('verify.extras')}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {en
              ? 'Generated automatically from inconsistencies or figures that need an explanation before a final decision.'
              : 'تُولَّد تلقائيًا من التناقضات أو الأرقام التي تحتاج تفسيرًا قبل القرار النهائي.'}
          </p>
          <div className="mt-4 space-y-3">
            {data.extras.map((e) => (
              <div key={e.key} className="rounded-xl border border-slate-200 p-4">
                <label className="text-sm font-semibold leading-6 text-slate-800">{en ? e.qEn : e.q}</label>
                <div className="mt-2 flex gap-2">
                  <textarea
                    className="textarea !min-h-[3rem] text-sm"
                    rows={2}
                    value={extraDraft[e.key] ?? ''}
                    disabled={!data.canEdit}
                    onChange={(ev) => setExtraDraft((d) => ({ ...d, [e.key]: ev.target.value }))}
                  />
                  {data.canEdit && (
                    <button
                      className="btn-primary shrink-0 self-end !py-2 text-xs"
                      disabled={busy === `e-${e.key}` || !(extraDraft[e.key] ?? '').trim()}
                      onClick={() => post({ action: 'extra', key: e.key, answer: extraDraft[e.key] }, `e-${e.key}`)}
                    >
                      {en ? 'Save' : 'حفظ'}
                    </button>
                  )}
                </div>
                {data.state.extras?.[e.key] && data.state.extras[e.key] !== extraDraft[e.key] && (
                  <div className="mt-1 text-[11px] text-emerald-700">{en ? 'Saved answer:' : 'الإجابة المحفوظة:'} {data.state.extras[e.key]}</div>
                )}
              </div>
            ))}
            {data.extras.length === 0 && (
              <div className="text-sm text-slate-500">{en ? 'No follow-up questions — the answers are internally consistent.' : 'لا أسئلة إضافية — الإجابات متسقة داخليًا.'}</div>
            )}
          </div>
        </section>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/valuation/${data.valuationId}/report`} className="btn-primary">
            {t('verify.report')}
          </Link>
          <Link href="/applications" className="btn-ghost">
            {t('nav.workspace')}
          </Link>
        </div>
      </main>
    </div>
  );
}
