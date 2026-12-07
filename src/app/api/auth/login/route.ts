import { NextResponse } from 'next/server';
import { z } from 'zod';
import { login, createToken, sessionCookieOptions, SESSION_COOKIE, HttpError } from '@/lib/auth';
import { readJsonSafe, clientIp, assertSameOrigin } from '@/lib/security';
import { checkLoginThrottle, recordLoginAttempt, clearEmailFailures } from '@/lib/rate-limit';
import { audit } from '@/lib/audit';

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(180),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const parsed = LoginSchema.safeParse(await readJsonSafe<unknown>(req, 8 * 1024));
    if (!parsed.success) {
      // لا نكشف أي حقل فشل — رسالة واحدة
      return NextResponse.json({ ok: false, error: 'بيانات الدخول غير صحيحة' }, { status: 400 });
    }
    const { email, password } = parsed.data;

    const throttle = await checkLoginThrottle(email, ip);
    if (throttle.blocked) {
      return NextResponse.json(
        { ok: false, error: 'محاولات دخول كثيرة. حاول بعد 15 دقيقة.' },
        { status: 429, headers: { 'Retry-After': String(throttle.retryAfterSec) } },
      );
    }

    let session;
    try {
      session = await login(email, password);
    } catch (e) {
      await recordLoginAttempt(email, ip, false);
      if (e instanceof HttpError) {
        return NextResponse.json({ ok: false, error: 'بيانات الدخول غير صحيحة' }, { status: e.status });
      }
      throw e;
    }

    await Promise.all([recordLoginAttempt(email, ip, true), clearEmailFailures(email)]);
    const token = createToken({ uid: session.uid, role: session.role, name: session.name, email: session.email });
    const res = NextResponse.json({ ok: true, data: { role: session.role, name: session.name } });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(req));
    await audit(session, 'User', session.uid, 'تسجيل دخول');
    return res;
  } catch (e) {
    if (e instanceof HttpError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    console.error('[login]', e);
    return NextResponse.json({ ok: false, error: 'تعذر إكمال الطلب. حاول لاحقًا.' }, { status: 500 });
  }
}
