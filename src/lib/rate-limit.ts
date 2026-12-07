import { prisma } from './db';

/**
 * تحديد معدل محاولات الدخول — يعتمد على جدول التدقيق الموجود (AuditLog)
 * بدل جدول جديد، فيعمل على Serverless بلا حالة مشتركة وبلا هجرة قاعدة بيانات.
 */

const WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILS_PER_EMAIL = 5;
export const MAX_FAILS_PER_IP = 20;

export interface ThrottleResult {
  blocked: boolean;
  retryAfterSec: number;
  reason: 'email' | 'ip' | null;
}

export async function checkLoginThrottle(email: string, ip: string): Promise<ThrottleResult> {
  const since = new Date(Date.now() - WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([
    prisma.auditLog.count({
      where: { entity: 'LoginAttempt', entityId: email, action: 'فشل', at: { gte: since } },
    }),
    prisma.auditLog.count({
      where: { entity: 'LoginAttempt', entityId: `ip:${ip}`, action: 'فشل', at: { gte: since } },
    }),
  ]);

  if (byEmail >= MAX_FAILS_PER_EMAIL) {
    return { blocked: true, retryAfterSec: Math.ceil(WINDOW_MS / 1000), reason: 'email' };
  }
  if (byIp >= MAX_FAILS_PER_IP) {
    return { blocked: true, retryAfterSec: Math.ceil(WINDOW_MS / 1000), reason: 'ip' };
  }
  return { blocked: false, retryAfterSec: 0, reason: null };
}

export async function recordLoginAttempt(email: string, ip: string, ok: boolean): Promise<void> {
  const action = ok ? 'نجاح' : 'فشل';
  await prisma.auditLog.create({
    data: {
      userName: email.slice(0, 180),
      role: 'GUEST',
      entity: 'LoginAttempt',
      entityId: email,
      action,
      after: JSON.stringify({ ip }),
    },
  });
  if (!ok) {
    await prisma.auditLog.create({
      data: {
        userName: email.slice(0, 180),
        role: 'GUEST',
        entity: 'LoginAttempt',
        entityId: `ip:${ip}`,
        action,
        after: JSON.stringify({ email }),
      },
    });
  }
  // تنظيف فرصة: حذف المحاولات الأقدم من 7 أيام
  if (Math.random() < 0.05) {
    await prisma.auditLog.deleteMany({
      where: { entity: 'LoginAttempt', at: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    }).catch(() => undefined);
  }
}

/** نجاح الدخول يمسح عداد البريد (لا يمسح عداد الـIP لمنع التوزيع على حسابات) */
export async function clearEmailFailures(email: string): Promise<void> {
  await prisma.auditLog.deleteMany({ where: { entity: 'LoginAttempt', entityId: email, action: 'فشل' } }).catch(() => undefined);
}
