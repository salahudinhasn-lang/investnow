'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Card, TopBar, useSession } from '@/components/ui';
import CompanyTab from './tabs/CompanyTab';
import FinancialTab from './tabs/FinancialTab';
import StageTab from './tabs/StageTab';
import QuestionsTab from './tabs/QuestionsTab';
import DocumentsTab from './tabs/DocumentsTab';
import GatesTab from './tabs/GatesTab';
import ResultsTab from './tabs/ResultsTab';
import type { EngineOutput } from '@/lib/engine/types';

const TABS = [
  ['company', 'الشركة والطلب'],
  ['financial', 'القوائم المالية'],
  ['stage', 'تحديد المرحلة'],
  ['questions', 'الأسئلة (64)'],
  ['documents', 'المستندات والأعمار'],
  ['gates', 'بوابات القرار'],
  ['results', 'لوحة النتائج'],
] as const;

export interface Detail {
  application: {
    id: string; code: string; type: string; amount: number | null; tenorMonths: number | null;
    uses: string; collateralType: string; collateralValue: number | null;
    financingInForecast: boolean; status: string; nogoFlags: string; pendingManualChecks: string;
    company: {
      id: string; name: string; commercialRegister: string; sector: string;
      stageMethod: string; stageManual: string | null; goingConcernDoubt: string;
      defaultProbability: number | null; topCustomer: number | null; top3Customers: number | null;
      topSupplier: number | null; ltmRevenue: number | null; ltmPrevRevenue: number | null;
    };
    statements: { id: string; kind: string; year: number; label: string; sourceType: string; fields: string }[];
    answers: { questionId: number; answer: string | null; applicable: boolean; verification: string; justification: string | null; documentName: string | null }[];
    documents: { name: string; status: string; note: string | null }[];
    agings: { kind: string; requested: boolean; status: string; reportRef: string | null; matchApproval: string | null; qualityResult: string | null; reviewer: string | null; waiverReason: string | null }[];
  };
  questions: { id: number; section: string; text: string; weight: number; care: number; stop: number; evidence: string; options: { grade: number; label: string }[]; stageCoeffs: { nascent: number; growth: number; mature: number } | null }[];
  docDefs: { name: string; linksJson: string }[];
  indicators: { id: number; scope: string; key: string; name: string; weight: number; importance: boolean; sectorRef: boolean }[];
}

export default function Workspace({ id }: { id: string }) {
  const { session } = useSession();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [output, setOutput] = useState<EngineOutput | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('company');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const j = await fetch(`/api/applications/${id}`).then((r) => r.json());
    if (j.ok) setDetail(j.data);
  }, [id]);

  const run = useCallback(async () => {
    setBusy(true); setMsg('');
    const j = await fetch(`/api/applications/${id}/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const r = await j.json();
    setBusy(false);
    if (r.ok) {
      setOutput(r.data);
      setMsg('');
      load();
    } else setMsg(r.error ?? 'فشل التشغيل');
  }, [id, load]);

  useEffect(() => { load(); }, [load]);

  const patch = async (data: Record<string, unknown>) => {
    setBusy(true); setMsg('');
    const j = await fetch(`/api/applications/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    const r = await j.json();
    setBusy(false);
    if (r.ok) { await load(); setMsg('تم الحفظ'); setTimeout(() => setMsg(''), 2000); }
    else setMsg(r.error ?? 'فشل الحفظ');
  };

  if (!detail) return <main className="p-8 text-center text-slate-500">جارٍ التحميل…</main>;
  const app = detail.application;
  const canWrite = session && session.role !== 'AUDITOR';

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-700">{app.company.name}</h1>
            <div className="text-sm text-slate-500 flex gap-2 items-center">
              <span className="num font-bold text-brand-700">{app.code}</span>·
              <span>{app.company.sector}</span>·<span>{app.type}</span>·
              <Badge color={app.status === 'محسوم' ? 'green' : 'amber'}>{app.status}</Badge>
            </div>
          </div>
          <div className="ms-auto flex gap-2 items-center flex-wrap">
            <a className="btn-ghost" href={`/api/applications/${id}/report?format=xlsx`}>تصدير Excel</a>
            <Link className="btn-primary" href={`/applications/${id}/report`}>تقرير القرار</Link>
            <a className="btn-ghost" href={`/api/applications/${id}/report?format=pdf`}>تصدير PDF</a>
            <button className="btn-primary" onClick={run} disabled={busy || !canWrite}>
              {busy ? 'جارٍ التشغيل…' : output ? 'إعادة تشغيل المحرك' : 'تشغيل المحرك'}
            </button>
          </div>
        </div>
        {msg && <div className="text-sm font-semibold text-brand-700">{msg}</div>}

        <nav className="flex gap-1 flex-wrap border-b border-slate-200">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 text-sm font-bold rounded-t-lg ${tab === key ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-brand-50 border border-slate-200 border-b-0'}`}
            >
              {label}
              {key === 'results' && output && (
                <span className="num me-1">({output.totalScore?.toFixed(2) ?? '—'})</span>
              )}
            </button>
          ))}
        </nav>

        {tab === 'company' && <CompanyTab detail={detail} patch={patch} canWrite={!!canWrite} />}
        {tab === 'financial' && <FinancialTab detail={detail} output={output} canWrite={!!canWrite} onChanged={load} />}
        {tab === 'stage' && <StageTab detail={detail} output={output} patch={patch} canWrite={!!canWrite} />}
        {tab === 'questions' && <QuestionsTab detail={detail} output={output} canWrite={!!canWrite} onChanged={load} />}
        {tab === 'documents' && <DocumentsTab detail={detail} output={output} canWrite={!!canWrite} onChanged={load} />}
        {tab === 'gates' && <GatesTab output={output} detail={detail} patch={patch} canWrite={!!canWrite} run={run} />}
        {tab === 'results' && <ResultsTab output={output} applicationId={id} />}
      </main>
    </>
  );
}

export function NoOutput({ hint }: { hint: string }) {
  return <Card><div className="text-center text-slate-400 py-10">{hint}</div></Card>;
}
