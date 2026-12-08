import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { LoginForm } from '@/components/LoginForm';

export const metadata = { title: 'InvestNow | Sign in' };

/**
 * صفحة الدخول: إن كانت الجلسة سارية لا نعرض النموذج أصلًا — نعيد المستخدم إلى
 * وجهته. هذا ما كان يجعل العودة إلى الصفحة الرئيسية تبدو كتسجيل خروج.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const sp = (await searchParams) ?? {};
  const raw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const next = typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/applications';

  const session = await getSession();
  if (session) redirect(next);

  return <LoginForm initialNext={next} />;
}
