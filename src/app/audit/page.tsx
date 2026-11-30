'use client';

import { useEffect, useState } from 'react';
import { Card, TopBar, useSession } from '@/components/ui';

interface Log { id: string; userName: string; role: string; entity: string; entityId: string; action: string; before: string | null; after: string | null; at: string }

export default function AuditPage() {
  const { session } = useSession();
  const [logs, setLogs] = useState<Log[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/audit?limit=300').then((r) => r.json()).then((j) => setLogs(j.data ?? []));
  }, []);

  return (
    <>
      <TopBar role={session?.roleLabel} name={session?.name} />
      <main className="max-w-7xl mx-auto p-4 space-y-3">
        <h1 className="text-xl font-extrabold text-slate-700">سجل التدقيق — من غيّر ماذا ومتى</h1>
        <Card title={`السجلات (${logs.length})`}>
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>التاريخ</th><th>المستخدم</th><th>الدور</th><th>الكيان</th><th>المعرف</th><th>الإجراء</th><th>التفاصيل</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="num text-xs">{new Date(l.at).toLocaleString('ar-SA')}</td>
                    <td className="font-semibold">{l.userName}</td>
                    <td className="text-xs">{l.role}</td>
                    <td>{l.entity}</td>
                    <td className="num text-xs" dir="ltr">{l.entityId.slice(0, 18)}</td>
                    <td>{l.action}</td>
                    <td>
                      {(l.before || l.after) ? (
                        <>
                          <button className="text-xs text-brand-700 font-bold" onClick={() => setExpanded(expanded === l.id ? null : l.id)}>
                            {expanded === l.id ? 'إخفاء' : 'عرض قبل/بعد'}
                          </button>
                          {expanded === l.id && (
                            <div className="grid grid-cols-2 gap-2 mt-1">
                              <pre className="text-[10px] bg-slate-50 rounded p-1 max-h-40 overflow-auto whitespace-pre-wrap" dir="ltr">{l.before ? JSON.stringify(JSON.parse(l.before), null, 1).slice(0, 2000) : '—'}</pre>
                              <pre className="text-[10px] bg-slate-50 rounded p-1 max-h-40 overflow-auto whitespace-pre-wrap" dir="ltr">{l.after ? JSON.stringify(JSON.parse(l.after), null, 1).slice(0, 2000) : '—'}</pre>
                            </div>
                          )}
                        </>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </>
  );
}
