import { prisma } from '@/lib/db';
import { requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { balanceDiff } from '@/lib/engine/indicators';

const FIELDS = ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    const body = await readJson<{ statements: { kind: string; year: number; label: string; sourceType: string; fields: Record<string, number | null> }[] }>(req);
    const results: { year: number; kind: string; balanceDiff: number }[] = [];
    for (const st of body.statements) {
      const fields: Record<string, number | null> = {};
      for (const f of FIELDS) fields[f] = st.fields[f] ?? null;
      const probe = { cash: fields.cash, sti: fields.sti, ar: fields.ar, inv: fields.inv, oca: fields.oca, nfa: fields.nfa, onca: fields.onca, ap: fields.ap, std: fields.std, cltd: fields.cltd, ocl: fields.ocl, ltd: fields.ltd, oncl: fields.oncl, cap: fields.cap, re: fields.re } as never;
      const diff = balanceDiff(probe);
      results.push({ year: st.year, kind: st.kind, balanceDiff: diff });
      await prisma.financialStatement.upsert({
        where: { applicationId_kind_year: { applicationId: id, kind: st.kind, year: st.year } },
        create: { applicationId: id, kind: st.kind, year: st.year, label: st.label, sourceType: st.sourceType, fields: JSON.stringify(fields) },
        update: { label: st.label, sourceType: st.sourceType, fields: JSON.stringify(fields) },
      });
    }
    await prisma.application.update({ where: { id }, data: { status: 'قيد الإدخال' } });
    await audit(s, 'FinancialStatement', id, 'حفظ قوائم', null, { count: body.statements.length });
    return { results };
  });
}
