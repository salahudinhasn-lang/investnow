import { prisma } from '@/lib/db';
import { requireSession, requireWriter, HttpError } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { z } from 'zod';
import { readJsonSafe } from '@/lib/security';


const noMarkup = (v: string) => !/<[a-z!/]/i.test(v);
const Text = (min: number, max: number) => z.string().trim().min(min).max(max).refine(noMarkup, 'وسوم غير مسموحة');

const CreateSchema = z.object({
  name: Text(2, 120),
  commercialRegister: z.string().trim().regex(/^[0-9]{10}$/, 'السجل التجاري 10 أرقام'),
  sector: Text(2, 40),
  type: z.enum(['تمويل دين', 'استثمار', 'مختلط']),
  amount: z.number().finite().min(0).max(5_000_000_000).nullable().optional(),
  tenorMonths: z.number().int().min(1).max(360).nullable().optional(),
  uses: Text(0, 500).optional(),
  stageMethod: Text(0, 40).optional(),
  stageManual: Text(0, 40).nullable().optional(),
});

export async function GET() {
  return handle(async () => {
    const s = await requireSession();
    // المحلل يرى طلباته فقط؛ بقية الأدوار (مراجع/لجنة/سياسة/مدقق) ترى الكل
    const where = s.role === 'ANALYST' ? { ownerId: s.uid } : {};
    const apps = await prisma.application.findMany({
      where,
      include: { company: true, decisions: { orderBy: { at: 'desc' }, take: 1 } },
      // ملاحظة: id موجود في النموذج ويُعاد دائمًا
      orderBy: { createdAt: 'desc' },
    });
    return apps.map((a) => ({
      id: a.id, code: a.code, company: a.company.name, sector: a.company.sector,
      type: a.type, amount: a.amount, tenorMonths: a.tenorMonths, status: a.status,
      stage: a.company.stageManual,
      lastDecision: a.decisions[0] ? { level: a.decisions[0].level, score: a.decisions[0].score, label: a.decisions[0].scoreLabel, at: a.decisions[0].at } : null,
    }));
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireWriter('ANALYST', 'REVIEWER', 'POLICY_MANAGER');
    const parsed = CreateSchema.safeParse(await readJsonSafe<unknown>(req, 32 * 1024));
    if (!parsed.success) {
      throw new HttpError(400, 'بيانات الطلب غير صالحة: ' + parsed.error.issues[0].message);
    }
    const body = parsed.data;
    const code = 'APP-' + Date.now().toString(36).toUpperCase();
    const company = await prisma.company.create({
      data: {
        name: body.name, commercialRegister: body.commercialRegister, sector: body.sector,
        stageMethod: body.stageMethod ?? 'آلي من النمو', stageManual: body.stageManual ?? null,
      },
    });
    const app = await prisma.application.create({
      data: {
        companyId: company.id, code, ownerId: s.uid, type: body.type, amount: body.amount ?? null,
        tenorMonths: body.tenorMonths ?? null, uses: body.uses ?? '', status: 'مسودة',
      },
    });
    await audit(s, 'Application', app.id, 'إنشاء', null, { code, company: body.name });
    return { id: app.id, code };
  });
}
