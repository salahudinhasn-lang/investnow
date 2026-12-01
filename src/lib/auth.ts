import { createHmac, timingSafeEqual, scryptSync } from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from './db';

/**
 * مصادقة بجلسات موقّعة (HMAC) — خفيفة وبلا اعتماديات خارجية.
 * الأدوار الخمسة: محلل / مراجع / لجنة ائتمان / مدير سياسة / مدقق (قراءة فقط).
 */
const SECRET = process.env.AUTH_SECRET || 'dev-secret-change-me-in-production';
const COOKIE = 'crp_session';
const TTL_MS = 1000 * 60 * 60 * 12; // 12 ساعة

export type Role = 'ANALYST' | 'REVIEWER' | 'COMMITTEE' | 'POLICY_MANAGER' | 'AUDITOR';

export const ROLE_LABELS: Record<Role, string> = {
  ANALYST: 'محلل',
  REVIEWER: 'مراجع',
  COMMITTEE: 'لجنة ائتمان',
  POLICY_MANAGER: 'مدير سياسة',
  AUDITOR: 'مدقق (قراءة فقط)',
};

export interface Session { uid: string; role: Role; name: string; email: string; exp: number }

function sign(data: string): string {
  return createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function createToken(s: Omit<Session, 'exp'>): string {
  const payload: Session = { ...s, exp: Date.now() + TTL_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session;
    if (payload.exp < Date.now()) return null;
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

export async function login(email: string, password: string): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active) throw new HttpError(401, 'بيانات الدخول غير صحيحة');
  const [salt, hash] = user.passwordHash.split(':');
  const calc = scryptSync(password, salt, 64);
  if (!timingSafeEqual(Buffer.from(hash, 'hex'), calc)) throw new HttpError(401, 'بيانات الدخول غير صحيحة');
  return { uid: user.id, role: user.role as Role, name: user.name, email: user.email, exp: 0 };
}

export const SESSION_COOKIE = COOKIE;
export const SESSION_TTL = TTL_MS;

/**
 * خيارات كوكي الجلسة — على HTTPS (خلف بوابة النشر أو داخل إطار المعاينة المدمج) يلزم
 * SameSite=None + Secure ليُحفظ الكوكي ويُرسل في سياق الأطراف الثالثة؛ على HTTP المحلي يبقى Lax.
 */
export function sessionCookieOptions(req?: Request) {
  const h = (n: string) => (req?.headers.get(n) ?? '').toLowerCase();
  const https = h('x-forwarded-proto').split(',')[0].trim() === 'https' || h('referer').startsWith('https://');
  return { path: '/', httpOnly: true, sameSite: (https ? 'none' : 'lax') as 'none' | 'lax', secure: https };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
