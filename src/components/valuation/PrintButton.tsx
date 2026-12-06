'use client';

export function PrintButton({ label = 'طباعة / PDF' }: { label?: string }) {
  return (
    <button className="btn-ghost" onClick={() => window.print()}>
      {label}
    </button>
  );
}
