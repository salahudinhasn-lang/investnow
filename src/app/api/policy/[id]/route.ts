import { prisma } from '@/lib/db';
import { requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { HttpError } from '@/lib/auth';
import { parsePolicyJson } from '@/lib/policy-validation';
import { audit } from '@/lib/audit';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireWriter('POLICY_MANAGER', 'ANALYST', 'REVIEWER', 'COMMITTEE');
    const { id } = await params;
    return prisma.policyVersion.findUnique({ where: { id } });
  });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('POLICY_MANAGER');
    const { id } = await params;
    const body = await readJson<{ settingsJson?: string; notes?: string }>(req);
    const before = await prisma.policyVersion.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, 'النسخة غير موجودة');
    if (before.status === 'معتمد رسميًا') throw new HttpError(409, 'لا يُعدَّل إصدار معتمد رسميًا — أنشئ نسخة جديدة');
    const nextSettings = body.settingsJson === undefined ? before.settingsJson : JSON.stringify(parsePolicyJson(body.settingsJson));
    const v = await prisma.policyVersion.update({
      where: { id },
      data: { settingsJson: nextSettings, notes: body.notes ?? before.notes },
    });
    await audit(s, 'Policy', id, 'تعديل إعدادات', JSON.parse(before.settingsJson), body.settingsJson ? JSON.parse(nextSettings) : undefined);
    return v;
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireWriter('POLICY_MANAGER');
    const { id } = await params;
    const body = await readJson<{ status: 'معتمد مؤقتًا' | 'معتمد رسميًا' | 'مقترح'; notes?: string }>(req);
    const before = await prisma.policyVersion.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, 'النسخة غير موجودة');
    const v = await prisma.policyVersion.update({
      where: { id },
      data: {
        status: body.status, approvedBy: s.name, approvedAt: new Date(),
        activatedAt: body.status !== 'مقترح' ? new Date() : null, notes: body.notes ?? before.notes,
      },
    });
    await audit(s, 'Policy', id, `اعتماد (${body.status})`, { status: before.status }, { status: body.status, by: s.name });
    return v;
  });
}
