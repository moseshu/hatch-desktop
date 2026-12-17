import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import ar from "./ar.json";
import bg from "./bg.json";
import bn from "./bn.json";
import cs from "./cs.json";
import da from "./da.json";
import de from "./de.json";
import el from "./el.json";
import en_GB from "./en-GB.json";
import en from "./en.json";
import es from "./es.json";
import es_419 from "./es-419.json";
import fi from "./fi.json";
import fil from "./fil.json";
import fr from "./fr.json";
import he from "./he.json";
import hi from "./hi.json";
import hr from "./hr.json";
import hu from "./hu.json";
import id from "./id.json";
import it from "./it.json";
import ja from "./ja.json";
import ko from "./ko.json";
import ms from "./ms.json";
import nb from "./nb.json";
import nl from "./nl.json";
import pl from "./pl.json";
import pt_BR from "./pt-BR.json";
import pt_PT from "./pt-PT.json";
import ro from "./ro.json";
import ru from "./ru.json";
import sk from "./sk.json";
import sr from "./sr.json";
import sv from "./sv.json";
import th from "./th.json";
import tr from "./tr.json";
import uk from "./uk.json";
import vi from "./vi.json";
import zh_CN from "./zh-CN.json";
import zh_TW from "./zh-TW.json";

/**
 * i18n: UI language follows the system by default (Electron app.getLocale()
 * via preload, otherwise navigator.languages), with a manual override in
 * Settings persisted to localStorage. Adding a language = adding a pack
 * file here; components only reference keys via t().
 */

/**
 * Language packs. Multi-language by design: add a pack file and one
 * entry here (tag + native name) and it appears in Settings and in
 * system-locale matching automatically. Default is follow-system.
 */
export const PACKS = {
  "ar": { name: "العربية", pack: ar },
  "bg": { name: "Български", pack: bg },
  "bn": { name: "বাংলা", pack: bn },
  "cs": { name: "Čeština", pack: cs },
  "da": { name: "Dansk", pack: da },
  "de": { name: "Deutsch", pack: de },
  "el": { name: "Ελληνικά", pack: el },
  "en-GB": { name: "English (UK)", pack: en_GB },
  "en": { name: "English", pack: en },
  "es": { name: "Español", pack: es },
  "es-419": { name: "Español (Latinoamérica)", pack: es_419 },
  "fi": { name: "Suomi", pack: fi },
  "fil": { name: "Filipino", pack: fil },
  "fr": { name: "Français", pack: fr },
  "he": { name: "עברית", pack: he },
  "hi": { name: "हिन्दी", pack: hi },
  "hr": { name: "Hrvatski", pack: hr },
  "hu": { name: "Magyar", pack: hu },
  "id": { name: "Bahasa Indonesia", pack: id },
  "it": { name: "Italiano", pack: it },
  "ja": { name: "日本語", pack: ja },
  "ko": { name: "한국어", pack: ko },
  "ms": { name: "Bahasa Melayu", pack: ms },
  "nb": { name: "Norsk bokmål", pack: nb },
  "nl": { name: "Nederlands", pack: nl },
  "pl": { name: "Polski", pack: pl },
  "pt-BR": { name: "Português (Brasil)", pack: pt_BR },
  "pt-PT": { name: "Português (Portugal)", pack: pt_PT },
  "ro": { name: "Română", pack: ro },
  "ru": { name: "Русский", pack: ru },
  "sk": { name: "Slovenčina", pack: sk },
  "sr": { name: "Српски", pack: sr },
  "sv": { name: "Svenska", pack: sv },
  "th": { name: "ไทย", pack: th },
  "tr": { name: "Türkçe", pack: tr },
  "uk": { name: "Українська", pack: uk },
  "vi": { name: "Tiếng Việt", pack: vi },
  "zh-CN": { name: "简体中文", pack: zh_CN },
  "zh-TW": { name: "繁體中文", pack: zh_TW },
} as const;

export type Locale = keyof typeof PACKS;
export type LocalePref = "system" | Locale;

export const AVAILABLE_LOCALES = Object.entries(PACKS).map(([tag, v]) => ({
  tag: tag as Locale,
  name: v.name,
}));
const PREF_KEY = "hatch_locale_pref";

declare global {
  interface Window {
    hatch?: {
      apiBase: () => Promise<string>;
      platform: string;
      locale?: () => Promise<string>;
    };
  }
}

function detectSystemLocale(tag?: string | null): Locale {
  const candidates = [tag, ...(navigator.languages ?? []), navigator.language].filter(
    (x): x is string => Boolean(x),
  );
  const tags = Object.keys(PACKS) as Locale[];
  for (const c of candidates) {
    const lower = c.toLowerCase();
    const exact = tags.find((tag) => tag.toLowerCase() === lower);
    if (exact) return exact;
    const lang = lower.split("-")[0];
    const byLang = tags.find((tag) => tag.toLowerCase().split("-")[0] === lang);
    if (byLang) return byLang;
  }
  return "en";
}

function lookup(pack: unknown, key: string): string | undefined {
  let cur: unknown = pack;
  for (const part of key.split(".")) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === "string" ? cur : undefined;
}

export interface I18n {
  locale: Locale;
  pref: LocalePref;
  setPref: (p: LocalePref) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  fmtDate: (ts: number) => string;
  fmtRelative: (ts: number) => string;
  fmtNumber: (n: number) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<LocalePref>(() => {
    const saved = localStorage.getItem(PREF_KEY);
    return saved === "system" || (saved !== null && saved in PACKS)
      ? (saved as LocalePref)
      : "system";
  });
  const [systemLocale, setSystemLocale] = useState<Locale>(() => detectSystemLocale());

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (window.hatch?.locale) {
        void window.hatch
          .locale()
          .then((tag) => {
            if (alive) setSystemLocale(detectSystemLocale(tag));
          })
          .catch(() => undefined);
      } else if (alive) {
        setSystemLocale(detectSystemLocale());
      }
    };
    refresh();
    window.addEventListener("languagechange", refresh);
    return () => {
      alive = false;
      window.removeEventListener("languagechange", refresh);
    };
  }, []);

  const locale: Locale = pref === "system" ? systemLocale : pref;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir =
      locale === "ar" || locale === "he" ? "rtl" : "ltr";
  }, [locale]);

  const setPref = useCallback((p: LocalePref) => {
    setPrefState(p);
    localStorage.setItem(PREF_KEY, p);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s = lookup(PACKS[locale].pack, key) ?? lookup(PACKS.en.pack, key);
      if (s === undefined) {
        if (import.meta.env.DEV) console.error(`[i18n] missing key: ${key}`);
        return key;
      }
      if (vars) {
        for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      }
      return s;
    },
    [locale],
  );

  const fmtDate = useCallback(
    (ts: number) =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(ts),
    [locale],
  );

  const fmtRelative = useCallback(
    (ts: number) => {
      const diffMs = ts - Date.now();
      const abs = Math.abs(diffMs);
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      if (abs < 60_000) return rtf.format(Math.round(diffMs / 1000), "second");
      if (abs < 3_600_000) return rtf.format(Math.round(diffMs / 60_000), "minute");
      if (abs < 86_400_000) return rtf.format(Math.round(diffMs / 3_600_000), "hour");
      if (abs < 30 * 86_400_000) return rtf.format(Math.round(diffMs / 86_400_000), "day");
      return fmtDate(ts);
    },
    [locale, fmtDate],
  );

  const fmtNumber = useCallback(
    (n: number) => new Intl.NumberFormat(locale).format(n),
    [locale],
  );

  const value = useMemo<I18n>(
    () => ({ locale, pref, setPref, t, fmtDate, fmtRelative, fmtNumber }),
    [locale, pref, setPref, t, fmtDate, fmtRelative, fmtNumber],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}
