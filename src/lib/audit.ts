import { prisma } from './db';
import { Session } from './auth';

/** سجل التدقيق: من غيّر ماذا ومتى — لكل إدخال وإعداد وقرار */
export async function audit(
  session: Session | null,
  entity: string,
  entityId: string,
  action: string,
  before?: unknown,
  after?: unknown,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: session?.uid ?? null,
      userName: session?.name ?? 'نظام',
      role: session?.role ?? 'SYSTEM',
      entity,
      entityId,
      action,
      before: before !== undefined ? JSON.stringify(before).slice(0, 20000) : null,
      after: after !== undefined ? JSON.stringify(after).slice(0, 20000) : null,
    },
  });
}
