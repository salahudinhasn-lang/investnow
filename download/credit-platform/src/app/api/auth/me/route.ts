import { NextResponse } from 'next/server';
import { getSession, ROLE_LABELS } from '@/lib/auth';

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: true, data: null });
  return NextResponse.json({ ok: true, data: { name: s.name, email: s.email, role: s.role, roleLabel: ROLE_LABELS[s.role] } });
}
