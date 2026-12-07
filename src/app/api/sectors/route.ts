import { prisma } from '@/lib/db';
import { requireSession, requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { loadAll } from '@/lib/engine/defaults';
import { HttpError } from '@/lib/auth';
import { z } from 'zod';

const SectorSchema = z.object({
  sector: z.string().trim().min(1).max(40),
  indicatorKey: z.string().trim().min(1).max(60),
  sectorValue: z.number().finite().min(-1e9).max(1e9),
  marketValue: z.number().finite().min(-1e9).max(1e9),
  note: z.string().trim().max(300).optional(),
});

export async function GET() {
  return handle(async () => {
    await requireSession();
    const rows = await prisma.sectorReference.findMany({ orderBy: [{ sector: 'asc' }, { indicatorKey: 'asc' }] });
    const { raw } = loadAll();
    const sectors = raw.sectors;
    return { rows, sectors };
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    const s = await requireWriter('POLICY_MANAGER');
    const parsed = SectorSchema.safeParse(await readJson<unknown>(req, 16 * 1024));
    if (!parsed.success) throw new HttpError(400, 'بيانات المرجع القطاعي غير صالحة: ' + parsed.error.issues[0].message);
    const body = parsed.data;
    const before = await prisma.sectorReference.findUnique({ where: { sector_indicatorKey: { sector: body.sector, indicatorKey: body.indicatorKey } } });
    const row = await prisma.sectorReference.upsert({
      where: { sector_indicatorKey: { sector: body.sector, indicatorKey: body.indicatorKey } },
      create: { ...body },
      update: { sectorValue: body.sectorValue, marketValue: body.marketValue, note: body.note, updatedBy: s.name },
    });
    await audit(s, 'SectorRef', `${body.sector}:${body.indicatorKey}`, 'تعديل مرجع قطاعي', before, row);
    return row;
  });
}
