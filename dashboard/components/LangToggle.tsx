"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANG_COOKIE, LANGS, t, type Lang } from "@/lib/i18n";

const NAME: Record<Lang, string> = { en: "English", hi: "हिंदी" };

/** English / हिंदी switch: saves the choice in the `lang` cookie and re-renders the server components. */
export function LangToggle({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function choose(next: Lang) {
    if (next === lang) return;
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t(lang).nav.language}
      className={`ml-auto inline-flex rounded-full border border-slate-300 p-0.5 text-sm dark:border-slate-600 ${pending ? "opacity-60" : ""}`}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} onClick={() => choose(l)}
          className={`rounded-full px-3 py-0.5 ${l === lang
            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}>
          {NAME[l]}
        </button>
      ))}
    </div>
  );
}
