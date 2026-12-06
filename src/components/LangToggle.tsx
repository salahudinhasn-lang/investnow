'use client';

import { useLocale } from '@/components/LocaleProvider';
import { LANGS } from '@/lib/i18n';

export function LangToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLocale();
  return (
    <div
      className="inline-flex items-center rounded-full border border-slate-200 bg-white p-0.5"
      role="group"
      aria-label="Language / اللغة"
    >
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          aria-pressed={lang === l.code}
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
            lang === l.code ? 'bg-brand-700 text-white' : 'text-slate-500 hover:text-brand-700'
          }`}
        >
          {compact ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}
