import React, { useMemo, useState } from "react";
import en from "../locales/en.json";
import vi from "../locales/vi.json";
import {
  I18nContext,
  type I18nContextValue,
  type TranslationParams,
  type UiLanguage,
} from "./context";

const dictionaries: Record<UiLanguage, Record<string, string>> = {
  en,
  vi,
};

function formatMessage(template: string, params?: TranslationParams) {
  if (!params) {
    return template;
  }
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) =>
    String(params[key] ?? `{{${key}}}`),
  );
}

export const I18nProvider: React.FC<{
  children: React.ReactNode;
  initialLocale?: UiLanguage;
}> = ({ children, initialLocale = "en" }) => {
  const [locale, setLocale] = useState<UiLanguage>(initialLocale);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => {
        const template = dictionaries[locale]?.[key] ?? key;
        return formatMessage(template, params);
      },
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};
