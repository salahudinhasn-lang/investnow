import { PrismaClient } from '@/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * قاعدة البيانات: PostgreSQL (Supabase) عبر Prisma 7 + driver adapter.
 *
 * - `DATABASE_URL` يُقرأ من البيئة: محليًا من `.env`، وعلى Vercel من إعدادات المشروع.
 * - على Vercel استخدم Connection Pooler (منفذ 6543 مع `pgbouncer=true&connection_limit=1`)
 *   لأن كل نسخة Serverless تفتح اتصالها الخاص؛ الاتصال المباشر (5432) يستنزف حدود Supabase.
 * - Prisma 7 لا يقبل `datasourceUrl`؛ يُمرَّر الاتصال عبر `PrismaPg`.
 */
export const DATABASE_URL = process.env.DATABASE_URL ?? '';

if (!DATABASE_URL) {
  console.warn('[db] DATABASE_URL غير مضبوط — استعلامات قاعدة البيانات ستفشل');
}

function createClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
