import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * حل مسار قاعدة SQLite بشكل حتمي ومتطابق بين Prisma CLI وزمن التشغيل:
 * - DATABASE_URL بمسار مطلق صالح المجلد تُستخدم كما هي (مسار المنصة الرسمي)
 * - المسار النسبي يُفسَّر دائمًا إلى db/custom.db في جذر المشروع (لا ينشق إلى مجلد prisma/)
 * - أي حالة أخرى: db/custom.db المضمّن في المستودع
 */
export function resolveDatabaseUrl(env = process.env.DATABASE_URL, cwd = process.cwd()): string {
  const canonical = path.join(cwd, 'db', 'custom.db');
  let file: string | null = null;
  if (env && env.startsWith('file:')) {
    const p = env.slice('file:'.length);
    file = path.isAbsolute(p) ? p : canonical;
  }
  if (!file || !fs.existsSync(path.dirname(file))) file = canonical;
  return `file:${file}`;
}

export const DATABASE_URL = resolveDatabaseUrl();

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: DATABASE_URL });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
