import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * قاعدة البيانات: PostgreSQL (Supabase).
 *
 * - `DATABASE_URL` يُقرأ من البيئة: محليًا من `.env`، وعلى Vercel من إعدادات المشروع.
 * - على Vercel استخدم Connection Pooler (منفذ 6543 مع `pgbouncer=true&connection_limit=1`)
 *   لأن كل نسخة Serverless تفتح اتصالها الخاص؛ الاتصال المباشر (5432) يستنزف حدود Supabase.
 * - لا يوجد أي مسار ملفات محلي بعد الآن؛ كل الحالة في Postgres.
 */
export const DATABASE_URL = process.env.DATABASE_URL ?? '';

if (!DATABASE_URL) {
  console.warn('[db] DATABASE_URL غير مضبوط — استعلامات قاعدة البيانات ستفشل');
}

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient(DATABASE_URL ? { datasourceUrl: DATABASE_URL } : undefined);

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
