import { createHmac, timingSafeEqual, scryptSync, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { prisma } from './db';

/**
 * مصادقة بجلسات موقّعة (HMAC) — خفيفة وبلا تخزين جلسات على السيرفر.
 * الأدوار: محلل / مراجع / لجنة ائتمان / مدير سياسة / مدقق (قراءة فقط).
 */
const COOKIE = 'crp_session';
/** مدة مطلقة للجلسة: 8 ساعات، والكوكي يعيش نفس المدة ولا يُجدَّد تلقائيًا */
export const SESSION_TTL = 1000 * 60 * 60 * 8;
const BCRYPT_COST = 12;

function secret(): string {
  const v = process.env.AUTH_SECRET ?? '';
  if (v.length >= 32) return v;
  if (process.env.NODE_ENV === 'production') {
    // فشل مغلق: لا جلسات بتوقيع افتراضي في الإنتاج
    throw new Error('AUTH_SECRET غير مضبوط أو أقصر من 32 حرفًا — أوقف التشغيل حتى يُضبط');
  }
  return v || 'dev-secret-change-me-in-production-0123456789';
}

export type Role = 'ANALYST' | 'REVIEWER' | 'COMMITTEE' | 'POLICY_MANAGER' | 'AUDITOR';

export const ROLE_LABELS: Record<Role, string> = {
  ANALYST: 'محلل',
  REVIEWER: 'مراجع',
  COMMITTEE: 'لجنة ائتمان',
  POLICY_MANAGER: 'مدير سياسة',
  AUDITOR: 'مدقق (قراءة فقط)',
};

export interface Session { uid: string; role: Role; name: string; email: string; exp: number; iat?: number }

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

export function createToken(s: Omit<Session, 'exp'>): string {
  const now = Date.now();
  const payload: Session = { ...s, iat: now, exp: now + SESSION_TTL };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  let expected: string;
  try {
    expected = sign(body);
  } catch {
    return null;
  }
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session;
    if (!payload?.uid || !payload?.role) return null;
    if (typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return verifyToken(store.get(COOKIE)?.value);
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new HttpError(401, 'يلزم تسجيل الدخول');
  return s;
}

export async function requireRole(...roles: Role[]): Promise<Session> {
  const s = await requireSession();
  if (!roles.includes(s.role)) throw new HttpError(403, 'لا يملك هذا الدور صلاحية هذا الإجراء');
  return s;
}

/** المدقق قراءة فقط: يمنع كل الإجراءات المعدِّلة */
export async function requireWriter(...roles: Role[]): Promise<Session> {
  const s = await requireRole(...roles);
  if (s.role === 'AUDITOR') throw new HttpError(403, 'حساب المدقق للقراءة فقط');
  return s;
}

/* ============ كلمات السر: bcrypt مع ترقية تلقائية من scrypt القديم ============ */

export function hashPassword(password: string): string {
  return 'bcrypt$' + bcrypt.hashSync(password, BCRYPT_COST);
}

/** يتحقق من الصيغتين: bcrypt$ (الحالية) و salt:hex (scrypt القديمة) */
export function verifyPassword(password: string, stored: string): { ok: boolean; needsRehash: boolean } {
  if (stored.startsWith('bcrypt$')) {
    try {
      return { ok: bcrypt.compareSync(password, stored.slice('bcrypt$'.length)), needsRehash: false };
    } catch {
      return { ok: false, needsRehash: false };
    }
  }
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return { ok: false, needsRehash: false };
  try {
    const calc = scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    if (expected.length !== calc.length) return { ok: false, needsRehash: false };
    const ok = timingSafeEqual(expected, calc);
    // الترقية تحدث فقط بعد تحقق ناجح
    return { ok, needsRehash: ok };
  } catch {
    return { ok: false, needsRehash: false };
  }
}

/** توليد كلمة مرور عشوائية قوية (تُستخدم في التهيئة أو إعادة التعيين) */
export function randomPassword(bytes = 18): string {
  return randomBytes(bytes).toString('base64url');
}

export async function login(email: string, password: string): Promise<Session> {
  const normalized = String(email ?? '').trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user || !user.active) throw new HttpError(401, 'بيانات الدخول غير صحيحة');
  const check = verifyPassword(String(password ?? ''), user.passwordHash);
  if (!check.ok) throw new HttpError(401, 'بيانات الدخول غير صحيحة');
  if (check.needsRehash) {
    // ترقية صامتة: لا يتغير شيء عند المستخدم، والهاش القديم يُستبدل
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(String(password)) } });
  }
  return { uid: user.id, role: user.role as Role, name: user.name, email: user.email, exp: 0 };
}

export const SESSION_COOKIE = COOKIE;

/**
 * خيارات كوكي الجلسة: HttpOnly + Secure (على HTTPS) + SameSite=Lax.
 * لا نستخدم SameSite=None لأن المنصة ليست مضمّنة في أطراف ثالثة، وNone يفتح باب CSRF.
 * Secure يُفرض في الإنتاج دائمًا بصرف النظر عن الترويسات القابلة للتلاعب.
 */
export function sessionCookieOptions(req?: Request) {
  const h = (n: string) => (req?.headers.get(n) ?? '').toLowerCase();
  const forwardedHttps = h('x-forwarded-proto').split(',')[0].trim() === 'https';
  const prod = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: prod || forwardedHttps,
    maxAge: Math.floor(SESSION_TTL / 1000),
  };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
