'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/** مكونات واجهة مشتركة (RTL) بأسلوب shadcn/ui */
export function Card({ title, children, actions, className = '' }: { title?: string; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={`card p-4 ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between mb-3">
          {title && <h3 className="font-bold text-slate-700">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

const BADGE_STYLES: Record<string, string> = {
  green: 'bg-emerald-100 text-emerald-700',
  red: 'bg-red-100 text-red-700',
  amber: 'bg-amber-100 text-amber-800',
  blue: 'bg-brand-100 text-brand-700',
  gray: 'bg-slate-100 text-slate-600',
  purple: 'bg-purple-100 text-purple-700',
};

export function Badge({ color = 'gray', children }: { color?: keyof typeof BADGE_STYLES; children: React.ReactNode }) {
  return <span className={`badge ${BADGE_STYLES[color] ?? BADGE_STYLES.gray}`}>{children}</span>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      {children}
    </div>
  );
}

export function Num({ value, digits = 2, suffix = '' }: { value: number | null | undefined; digits?: number; suffix?: string }) {
  if (value === null || value === undefined) return <span className="text-slate-400">—</span>;
  return <span className="num">{value.toFixed(digits)}{suffix}</span>;
}

export function Pct({ value, digits = 1 }: { value: number | null | undefined; digits?: number }) {
  return <Num value={value === null || value === undefined ? null : value * 100} digits={digits} suffix="%" />;
}

export function StatBox({ label, value, hint, color = 'blue' }: { label: string; value: React.ReactNode; hint?: string; color?: 'blue' | 'red' | 'green' | 'amber' | 'gray' }) {
  const colors = { blue: 'text-brand-700', red: 'text-red-600', green: 'text-emerald-600', amber: 'text-amber-600', gray: 'text-slate-500' };
  return (
    <div className="card p-3 text-center">
      <div className="text-xs text-slate-500 font-semibold">{label}</div>
      <div className={`text-xl font-extrabold num ${colors[color]}`}>{value}</div>
      {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

/** شريط علوي مع التنقل والأدوار */
export function TopBar({ role, name }: { role?: string; name?: string }) {
  const links = [
    ['/applications', 'لوحة الطلبات'],
    ['/valuation', 'التقييم المالي'],
    ['/settings', 'الإعدادات والسياسة'],
    ['/sectors', 'المراجع القطاعية'],
    ['/scenarios', 'السيناريوهات'],
    ['/audit', 'سجل التدقيق'],
  ];
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4 flex-wrap">
        <Link href="/applications" className="font-extrabold text-brand-700 text-lg">منصة التصنيف الائتماني</Link>
        <nav className="flex gap-1 flex-wrap text-sm">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="px-3 py-1.5 rounded-lg hover:bg-brand-50 text-slate-600 font-semibold">{label}</Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-3 text-sm">
          {name && <span className="text-slate-600">{name} <Badge color="blue">{role}</Badge></span>}
          <button
            className="btn-ghost !py-1"
            onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/login'; }}
          >خروج</button>
        </div>
      </div>
    </header>
  );
}

/** استخدام في الصفحات للحصول على الجلسة */
export function useSession() {
  const [session, setSession] = useState<{ name: string; role: string; roleLabel: string } | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((j) => {
      setSession(j.data);
      setLoading(false);
      if (!j.data) location.href = '/login';
    });
  }, []);
  return { session, loading };
}

/** مخطط المحاور (SVG بسيط RTL) */
export function AxisChart({ axes }: { axes: { name: string; score: number | null; weight: number }[] }) {
  const max = 9;
  return (
    <div className="flex items-end gap-3 justify-center h-48 pt-4" dir="ltr">
      {axes.map((a) => (
        <div key={a.name} className="flex flex-col items-center gap-1 w-14">
          <div className="num text-xs font-bold text-brand-700">{a.score === null ? '—' : a.score.toFixed(2)}</div>
          <div className="w-8 bg-slate-100 rounded-t relative" style={{ height: 140 }}>
            <div
              className="w-full bg-brand-500 rounded-t absolute bottom-0"
              style={{ height: `${a.score === null ? 0 : (a.score / max) * 100}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-500 text-center leading-tight h-8">{a.name}</div>
        </div>
      ))}
    </div>
  );
}
