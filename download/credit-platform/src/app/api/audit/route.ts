import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { handle } from '@/lib/api';

export async function GET(req: Request) {
  return handle(async () => {
    await requireSession();
    const limit = Number(new URL(req.url).searchParams.get('limit') ?? 200);
    return prisma.auditLog.findMany({ orderBy: { at: 'desc' }, take: Math.min(limit, 500) });
  });
}
