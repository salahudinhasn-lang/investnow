import { prisma } from '@/lib/db';
import { requireSession, requireWriter, HttpError } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { assertApplicationAccess } from '@/lib/authz';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    const { id } = await params;
    await assertApplicationAccess(s, id);
    const app = await prisma.application.findUnique({
      where: { id },
      include: {
        company: true, statements: true, answers: true, documents: true, agings: true,
        decisions: { orderBy: { at: 'desc' }, take: 1 },
      },
    });
    if (!app) throw new HttpError(404, 'الطلب غير موجود');
    const questions = await prisma.question.findMany({ include: { options: true, stageCoeffs: true }, orderBy: { id: 'asc' } });
    const docDefs = await prisma.documentDef.findMany({ orderBy: { id: 'asc' } });
    const indicators = await prisma.indicator.findMany();
    return { application: app, questions, docDefs, indicators };
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const { id } = await params;
    await assertApplicationAccess(s, id, { write: true });
    const body = await readJson<Record<string, unknown>>(req);
    const before = await prisma.application.findUnique({ where: { id }, include: { company: true } });
    if (!before) throw new HttpError(404, 'الطلب غير موجود');
    const companyFields = ['name', 'commercialRegister', 'sector', 'stageMethod', 'stageManual', 'goingConcernDoubt', 'defaultProbability', 'topCustomer', 'top3Customers', 'topSupplier', 'ltmRevenue', 'ltmPrevRevenue'] as const;
    const appFields = ['type', 'amount', 'tenorMonths', 'uses', 'collateralType', 'collateralValue', 'financingInForecast', 'nogoFlags', 'pendingManualChecks', 'status'] as const;
    const cData: Record<string, unknown> = {}, aData: Record<string, unknown> = {};
    for (const k of companyFields) if (k in body) cData[k] = body[k] === '' ? null : body[k];
    for (const k of appFields) if (k in body) aData[k] = body[k];
    await prisma.company.update({ where: { id: before.companyId }, data: cData });
    const app = await prisma.application.update({ where: { id }, data: aData });
    await audit(s, 'Application', id, 'تعديل', { company: before.company, app: { type: before.type, amount: before.amount } }, body);
    return app;
  });
}
