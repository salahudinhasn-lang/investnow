import { prisma } from '@/lib/db';
import { requireWriter } from '@/lib/auth';
import { assertApplicationAccess } from '@/lib/authz';
import { handle, readJson } from '@/lib/api';
import { HttpError } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { balanceDiff } from '@/lib/engine/indicators';
import { activePolicy } from '@/lib/mapping';
import { z } from 'zod';
import { readJsonSafe } from '@/lib/security';


const StatementSchema = z.object({
  kind: z.enum(['hist', 'proj']),
  year: z.number().int().min(1900).max(2100),
  label: z.string().trim().max(40).default(''),
  sourceType: z.string().trim().max(30).default('يدوي'),
  fields: z.record(z.string().max(8), z.number().finite().min(-1e12).max(1e12).nullable()).default({}),
});
const StatementsSchema = z.object({ statements: z.array(StatementSchema).min(1).max(30) });

const FIELDS = ['rev', 'cogs', 'sga', 'da', 'other', 'int', 'tax', 'cash', 'sti', 'ar', 'inv', 'oca', 'nfa', 'onca', 'ap', 'std', 'cltd', 'ocl', 'ltd', 'oncl', 'cap', 're', 'cfo', 'capex', 'prin', 'div', 'neweq', 'newdebt'];

/**
 * حفظ القوائم المالية — يرفض القبول إذا لم تتوازن أي سنة.
 * القيم تُحفظ كمسودة كي يستطيع المستخدم تصحيحها، لكن الطلب يبقى «مسودة»
 * ولا يستطيع المحرك إصدار قرار (فحص «توازن الميزانية» من نوع إيقاف).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const parsed = StatementsSchema.safeParse(await readJsonSafe<unknown>(req, 256 * 1024));
    if (!parsed.success) {
      throw new HttpError(400, 'بيانات القوائم غير صالحة: ' + parsed.error.issues[0].message);
    }
    const body = parsed.data;
    if (!body?.statements?.length) throw new HttpError(400, 'لا توجد قوائم للحفظ');

    const policy = await activePolicy();
    const tol = policy.proforma.baltol;

    const results: { year: number; kind: string; balanceDiff: number; balanced: boolean }[] = [];
    for (const st of body.statements) {
      const fields: Record<string, number | null> = {};
      for (const f of FIELDS) fields[f] = st.fields[f] ?? null;
      const probe = { cash: fields.cash, sti: fields.sti, ar: fields.ar, inv: fields.inv, oca: fields.oca, nfa: fields.nfa, onca: fields.onca, ap: fields.ap, std: fields.std, cltd: fields.cltd, ocl: fields.ocl, ltd: fields.ltd, oncl: fields.oncl, cap: fields.cap, re: fields.re } as never;
      const diff = balanceDiff(probe);
      results.push({ year: st.year, kind: st.kind, balanceDiff: diff, balanced: Math.abs(diff) <= tol });
      await prisma.financialStatement.upsert({
        where: { applicationId_kind_year: { applicationId: id, kind: st.kind, year: st.year } },
        create: { applicationId: id, kind: st.kind, year: st.year, label: st.label, sourceType: st.sourceType, fields: JSON.stringify(fields) },
        update: { label: st.label, sourceType: st.sourceType, fields: JSON.stringify(fields) },
      });
    }

    const bad = results.filter((r) => !r.balanced);
    await prisma.application.update({ where: { id }, data: { status: bad.length ? 'مسودة' : 'قيد الإدخال' } });
    await audit(s, 'FinancialStatement', id, bad.length ? 'حفظ قوائم مرفوض — ميزانية غير متوازنة' : 'حفظ قوائم', null, {
      count: body.statements.length,
      unbalanced: bad.map((b) => ({ year: b.year, diff: b.balanceDiff })),
    });

    if (bad.length) {
      const list = bad
        .map((b) => `سنة ${b.year} (${b.kind === 'hist' ? 'تاريخية' : 'متوقعة'}): فرق ${Math.round(b.balanceDiff).toLocaleString('ar-SA')} ريال`)
        .join(' · ');
      throw new HttpError(
        422,
        `لم تُقبل القوائم: الميزانية غير متوازنة (الأصول ≠ الخصوم + حقوق الملكية). ${list}. الحد المسموح ${tol.toLocaleString('ar-SA')} ريال. حُفظت القيم كمسودة لتصحيحها، والطلب لن يصدر قرارًا قبل التوازن.`,
      );
    }
    return { results };
  });
}

