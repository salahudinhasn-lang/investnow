import { NextResponse } from 'next/server';
import { login, createToken, sessionCookieOptions, SESSION_COOKIE, SESSION_TTL } from '@/lib/auth';
import { readJson } from '@/lib/api';
import { audit } from '@/lib/audit';

export async function POST(req: Request) {
  try {
    const { email, password } = await readJson<{ email: string; password: string }>(req);
    const session = await login(email, password);
    const token = createToken({ uid: session.uid, role: session.role, name: session.name, email: session.email });
    const res = NextResponse.json({ ok: true, data: { role: session.role, name: session.name } });
    res.cookies.set(SESSION_COOKIE, token, { ...sessionCookieOptions(req), maxAge: SESSION_TTL / 1000 });
    await audit(session, 'User', session.uid, 'تسجيل دخول');
    return res;
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'خطأ' }, { status: e instanceof Error && 'status' in e ? (e as { status: number }).status : 500 });
  }
}
