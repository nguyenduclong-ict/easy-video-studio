import { createContext } from "react";

export type UiLanguage = "en" | "vi";

export type TranslationParams = Record<string, string | number>;

export interface I18nContextValue {
  locale: UiLanguage;
  setLocale: (locale: UiLanguage) => void;
  t: (key: string, params?: TranslationParams) => string;
}

export const I18nContext = createContext<I18nContextValue | null>(null);
