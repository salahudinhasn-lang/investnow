import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import type { ValuationResult } from '@/lib/valuation/types';
import { buildChecklist, buildExtras, computeDecision, type VerificationState } from '@/lib/valuation/verify';
import { computeFundingScore } from '@/lib/valuation/funding-score';
import { VerifyWorkspace, type VerifyPayload } from '@/components/valuation/VerifyWorkspace';

export const dynamic = 'force-dynamic';

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const { id } = await params;
  if (!session) redirect(`/login?next=/valuation/${id}/verify`);

  const row = await prisma.valuation.findUnique({
    where: { id },
    include: { documents: { select: { id: true, itemKey: true, name: true, mime: true, size: true, createdAt: true } } },
  });
  if (!row) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">التقييم غير موجود / Valuation not found</h1>
          <Link href="/valuation" className="btn-primary mt-4 inline-flex">تقييم جديد / New valuation</Link>
        </div>
      </main>
    );
  }
  const seesAll = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'].includes(session.role);
  const isOwner = row.ownerId === session.uid;
  if (!seesAll && !isOwner) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 text-center">
          <h1 className="font-extrabold text-slate-700">لا تملك صلاحية هذا الملف / No access</h1>
          <Link href="/valuation" className="btn-primary mt-4 inline-flex">تقييم جديد / New valuation</Link>
        </div>
      </main>
    );
  }

  const answers = JSON.parse(row.inputsJson) as Record<string, unknown>;
  const result = JSON.parse(row.resultsJson) as ValuationResult;
  let state: VerificationState = { items: {}, extras: {} };
  try {
    const parsed = JSON.parse(row.verificationJson) as VerificationState;
    state = { items: parsed.items ?? {}, extras: parsed.extras ?? {} };
  } catch {
    state = { items: {}, extras: {} };
  }

  const payload: VerifyPayload = {
    valuationId: row.id,
    companyName: row.companyName,
    valueMid: row.valueMid,
    fundingScore: computeFundingScore(answers, result, state).score,
    status: row.status,
    finalDecision: row.finalDecision,
    items: buildChecklist(answers),
    extras: buildExtras(answers),
    state,
    decision: computeDecision(answers, result, state),
    documents: row.documents.map((d) => ({ id: d.id, itemKey: d.itemKey, name: d.name, mime: d.mime, size: d.size, createdAt: d.createdAt.toISOString() })),
    canEdit: isOwner || session.role === 'REVIEWER' || session.role === 'COMMITTEE',
  };

  return <VerifyWorkspace {...payload} />;
}
