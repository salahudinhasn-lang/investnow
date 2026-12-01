#!/usr/bin/env node
/**
 * ensure-db — تأمين جاهزية قاعدة البيانات قبل انطلاق خادم التطوير (`bun run dev`).
 * يعالج فشل Bun في تشغيل postinstall لحزمة Prisma (لا يتولّد Prisma Client تلقائيًا)
 * ويضمن وجود المخطط والمستخدمين في db/custom.db. لا يُسقط انطلاق الخادم أبدًا (يخرج 0 دائمًا).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const canonical = path.join(root, 'db', 'custom.db');
const log = (...a) => console.log('[ensure-db]', ...a);

function run(rel, args) {
  const bin = path.join(root, 'node_modules', '.bin', rel);
  const r = spawnSync(bin, args, { cwd: root, encoding: 'utf8', env: process.env });
  if (r.status !== 0) log(`فشل ${rel} ${args.join(' ')}:`, String(r.stderr || r.stdout || r.error || '').trim().slice(0, 400));
  return r.status === 0;
}

// 1) حل مسار القاعدة حتميًا (نفس قاعدة src/lib/db.ts) — مطلق دائمًا حتى يتطابق CLI مع زمن التشغيل
let file = null;
if (process.env.DATABASE_URL?.startsWith('file:')) {
  const p = process.env.DATABASE_URL.slice('file:'.length);
  file = path.isAbsolute(p) ? p : canonical;
}
if (!file || !fs.existsSync(path.dirname(file))) file = canonical;
fs.mkdirSync(path.dirname(file), { recursive: true });
process.env.DATABASE_URL = `file:${file}`;
log('قاعدة البيانات:', process.env.DATABASE_URL);

// 2) Prisma Client جاهز؟ وإلا ولّده
const require = createRequire(import.meta.url);
async function openClient() {
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    await prisma.$connect();
    return prisma;
  } catch {
    return null;
  }
}

let prisma = await openClient();
if (!prisma) {
  run('prisma', ['generate']);
  prisma = await openClient();
}
if (!prisma) {
  log('Prisma Client غير جاهز بعد — يُكمل الخادم الانطلاق');
  process.exit(0);
}

// 3) المخطط محدّث دائمًا (db push لا يغيّر شيئًا عند التطابق) + بذر البيانات عند الحاجة فقط
run('prisma', ['db', 'push', '--skip-generate']);
let users = 0;
try {
  users = await prisma.user.count();
} catch (e) {
  log('تعذر قراءة جدول المستخدمين:', String(e?.message || e).slice(0, 200));
  users = 0;
}
await prisma.$disconnect().catch(() => {});

if (users === 0) {
  log('قاعدة فارغة — بذر البيانات المرجعية والمستخدمين');
  run('tsx', ['prisma/seed.ts']);
} else {
  log(`جاهزة — ${users} مستخدمًا`);
}
process.exit(0);
