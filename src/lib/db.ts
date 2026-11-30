import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  // احتياط لبيئات النشر التي لا تتضمن .env — نفس المسار الذي يحسمه prisma db push
  datasourceUrl: process.env.DATABASE_URL || 'file:custom.db',
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
