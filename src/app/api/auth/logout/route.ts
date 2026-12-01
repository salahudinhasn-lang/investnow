import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';

export async function POST(req: Request) {
  const res = NextResponse.json({ ok: true });
  // نفس خيارات الكوكي الأصلي (Path/Secure/SameSite) حتى يُحذف فعليًا من المتصفح
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(req), maxAge: 0 });
  return res;
}
