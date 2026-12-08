'use client';

import { useEffect, useState } from 'react';

interface Review {
  verdict: 'ناجحة' | 'ناجحة بملاحظات' | 'فاشلة';
  blockers: number;
  warnings: number;
  passed: number;
  items: { key: string; name: string; status: string; detail: string; group: string }[];
}

export function SelfReviewCard({ applicationId }: { applicationId: string }) {
  const [review, setReview] = useState<Review | null>(null);
  const [last, setLast] = useState<{ at: string; by: string; action: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () =>
    fetch(`/api/applications/${applicationId}/self-review`)
      .then((r) => r.json())
      .then((j) => {
        setReview(j.data?.review ?? null);
        setLast(j.data?.lastRun ?? null);
      })
      .catch(() => {});

  useEffect(() => { load(); }, [applicationId]);

  const run = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch(`/api/applications/${applicationId}/self-review`, { method: 'POST' });
      const j = await r.json();
      if (j.ok) {
        setReview(j.data);
        setMsg('سُجّلت المراجعة في سجل التدقيق');
        load();
      } else {
        setMsg(j.error ?? 'تعذر التشغيل');
      }
    } finally {
      setBusy(false);
    }
  };

  const color = review?.verdict === 'ناجحة' ? 'text-emerald-700' : review?.verdict === 'فاشلة' ? 'text-red-600' : 'text-amber-700';

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="font-extrabold text-slate-800">المراجعة الذاتية للنظام</h3>
        <span className={`text-sm font-extrabold ${color}`}>{review?.verdict ?? '—'}</span>
        <span className="text-xs text-slate-500">
          ناجح {review?.passed ?? 0} · ملاحظات {review?.warnings ?? 0} · موانع {review?.blockers ?? 0}
        </span>
        <button className="btn-ghost !py-1 ms-auto" onClick={run} disabled={busy}>
          {busy ? 'جارٍ التشغيل…' : 'تشغيل وتسجيل'}
        </button>
      </div>
      {last && <div className="text-xs text-slate-500 mt-1">آخر تسجيل: {new Date(last.at).toLocaleString('en-US')} — {last.by}</div>}
      {msg && <div className="text-xs text-brand-700 mt-1">{msg}</div>}
      <div className="mt-2 max-h-56 overflow-auto">
        <table className="tbl">
          <thead><tr><th>المجموعة</th><th>الفحص</th><th>الحالة</th></tr></thead>
          <tbody>
            {(review?.items ?? []).map((i) => (
              <tr key={i.key}>
                <td className="text-xs">{i.group}</td>
                <td className="text-xs font-semibold">{i.name}</td>
                <td className={`text-xs font-bold ${i.status === 'ناجح' ? 'text-emerald-700' : i.status === 'مانع' ? 'text-red-600' : 'text-amber-700'}`}>{i.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <a className="text-xs font-bold text-brand-700 mt-2 inline-block" href={`/applications/${applicationId}/report`}>
        عرض تقرير القرار الكامل ←
      </a>
    </div>
  );
}
