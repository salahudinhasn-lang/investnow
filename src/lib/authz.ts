import { prisma } from './db';
import { HttpError, type Role, type Session } from './auth';

/** الأدوار الرقابية التي ترى كل الطلبات (المحلل يرى طلباته فقط) */
export const SUPERVISORY_ROLES: Role[] = ['REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR'];

export interface ApplicationRef {
  id: string;
  code: string;
  ownerId: string | null;
  status: string;
}

/**
 * حارس واحد لكل ما يتعلق بطلب: يتحقق من وجوده، ومن أن المستخدم مالكه
 * أو من أصحاب الأدوار الرقابية، ويمنع المدقق من أي إجراء معدِّل.
 * يُستدعى في كل مسار فرعي قبل قراءة أو كتابة أي بيانات.
 */
export async function assertApplicationAccess(
  session: Session,
  applicationId: string,
  opts: { write?: boolean } = {},
): Promise<ApplicationRef> {
  if (!applicationId || applicationId.length > 64) throw new HttpError(400, 'معرّف الطلب غير صالح');
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, code: true, ownerId: true, status: true },
  });
  if (!app) throw new HttpError(404, 'الطلب غير موجود');
  if (opts.write && session.role === 'AUDITOR') throw new HttpError(403, 'حساب المدقق للقراءة فقط');
  const isOwner = app.ownerId === session.uid;
  if (!isOwner && !SUPERVISORY_ROLES.includes(session.role)) {
    throw new HttpError(403, 'لا تملك صلاحية هذا الطلب');
  }
  return app;
}

/** هل يرى هذا الدور كل التقييمات/الطلبات؟ */
export function seesAll(session: Session): boolean {
  return SUPERVISORY_ROLES.includes(session.role);
}

/** سجل التدقيق: للمدقق ومدير السياسة فقط */
export function canReadAudit(session: Session): boolean {
  return session.role === 'AUDITOR' || session.role === 'POLICY_MANAGER';
}
