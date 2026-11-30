import { prisma } from '@/lib/db';
import { requireSession, requireWriter } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { audit } from '@/lib/audit';
import { loadAll } from '@/lib/engine/defaults';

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
    const body = await readJson<{ sector: string; indicatorKey: string; sectorValue: number; marketValue: number; note?: string }>(req);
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
