import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

/**
 * إعداد Prisma 7: رابط قاعدة البيانات لم يعد داخل schema.prisma.
 * يُستخدم للـCLI (generate / db push / migrate)، أما التطبيق فيمرّره عبر adapter في src/lib/db.ts.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL'),
  },
  migrations: {
    path: 'prisma/migrations',
  },
});
