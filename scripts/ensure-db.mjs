#!/usr/bin/env node
/**
 * ensure-db — تأمين جاهزية قاعدة البيانات قبل انطلاق خادم التطوير.
 *
 * - PostgreSQL (Supabase): يتحقق من الاتصال، وإن كان المخطط غير مطبَّق يطبّقه (prisma db push)
 *   ثم يبذر البيانات عند خلو جدول المستخدمين.
 * - لا يُسقط انطلاق الخادم أبدًا (يخرج 0 دائمًا)؛ الفشل هنا لا يمنع `next dev`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const log = (...a) => console.log('[ensure-db]', ...a);

/** قراءة .env يدويًا (السكربت يعمل قبل أن يحمّل Next متغيرات البيئة) */
function loadEnvFile() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

loadEnvFile();

function run(rel, args) {
  const bin = path.join(root, 'node_modules', '.bin', rel + (process.platform === 'win32' ? '.cmd' : ''));
  const r = spawnSync(bin, args, { cwd: root, encoding: 'utf8', env: process.env, shell: process.platform === 'win32' });
  if (r.status !== 0) log(`فشل ${rel} ${args.join(' ')}:`, String(r.stderr || r.stdout || r.error || '').trim().slice(0, 400));
  return r.status === 0;
}

const url = process.env.DATABASE_URL ?? '';
if (!url.startsWith('postgres')) {
  log('DATABASE_URL ليس رابط PostgreSQL — تخطّي تهيئة القاعدة (المتوقع: postgresql://…)');
  process.exit(0);
}

// أظهر المضيف فقط بلا كلمة المرور
try {
  const u = new URL(url);
  log('قاعدة البيانات:', `${u.hostname}:${u.port || 5432}${u.pathname}`);
} catch {
  log('تعذر تحليل DATABASE_URL');
}

const require = createRequire(import.meta.url);

async function openClient() {
  try {
    const { PrismaClient } = require('../src/generated/prisma/client.js');
    const { PrismaPg } = require('@prisma/adapter-pg');
    const prisma = new PrismaClient({ datasourceUrl: url });
    await prisma.$connect();
    await prisma.$queryRaw`select 1`;
    return prisma;
  } catch (e) {
    log('تعذر الاتصال:', String(e?.message || e).slice(0, 200));
    return null;
  }
}

let prisma = await openClient();
if (!prisma) {
  run('prisma', ['generate']);
  prisma = await openClient();
}
if (!prisma) {
  log('Prisma Client غير جاهز — يُكمل الخادم الانطلاق');
  process.exit(0);
}

// هل المخطط مطبَّق؟
let users = -1;
try {
  users = await prisma.user.count();
} catch {
  log('المخطط غير مطبَّق أو ناقص — تطبيق prisma db push');
  run('prisma', ['db', 'push', '--skip-generate']);
  try {
    users = await prisma.user.count();
  } catch (e) {
    log('تعذر قراءة جدول المستخدمين:', String(e?.message || e).slice(0, 200));
    users = -1;
  }
}
await prisma.$disconnect().catch(() => {});

if (users === 0) {
  log('قاعدة فارغة — بذر البيانات المرجعية والمستخدمين');
  run('npm', ['run', 'db:seed']);
} else if (users > 0) {
  log(`جاهزة — ${users} مستخدمًا`);
}

process.exit(0);
