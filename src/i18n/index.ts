import { useSyncExternalStore } from 'react';
import type { Language } from '../types';
import { getSettings, subscribeSettings } from '../data/settings';
import { messages, type MessageKey } from './messages';

export type { MessageKey };
export type TranslateVars = Record<string, string | number>;
export type Translate = (key: MessageKey, vars?: TranslateVars) => string;

const LOCALES: Record<Language, string> = { fr: 'fr-FR', en: 'en-GB' };

export function translate(lang: Language, key: MessageKey, vars?: TranslateVars): string {
  const template = messages[lang][key] ?? messages.fr[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) return match;
    return typeof value === 'number' ? new Intl.NumberFormat(LOCALES[lang]).format(value) : value;
  });
}

export interface I18n {
  lang: Language;
  locale: string;
  t: Translate;
  formatNumber: (value: number) => string;
  formatDate: (value: string | number | Date, withTime?: boolean) => string;
}

export function createI18n(lang: Language): I18n {
  const locale = LOCALES[lang];
  const numbers = new Intl.NumberFormat(locale);
  return {
    lang,
    locale,
    t: (key, vars) => translate(lang, key, vars),
    formatNumber: (value) => numbers.format(value),
    formatDate: (value, withTime = false) => {
      const date = new Date(value);
      return withTime ? date.toLocaleString(locale) : date.toLocaleDateString(locale);
    },
  };
}

const cache = new Map<Language, I18n>();

export function getI18n(lang: Language): I18n {
  let value = cache.get(lang);
  if (!value) { value = createI18n(lang); cache.set(lang, value); }
  return value;
}

/** Traductions de la langue courante (se met à jour quand le réglage change). */
export function useI18n(): I18n {
  const lang = useSyncExternalStore(subscribeSettings, () => getSettings().language);
  return getI18n(lang);
}
