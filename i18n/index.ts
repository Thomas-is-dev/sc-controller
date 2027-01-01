import { ref } from 'vue'
import { en } from './en'

export const languages = ['fr', 'en'] as const
export type Language = (typeof languages)[number]

const storageKey = 'language'

export const language = ref<Language>('fr')

/** The French text is the key; only English needs a dictionary (en.ts). */
export function t(text: string, params: Record<string, string | number> = {}) {
  const translated = language.value === 'en' && Object.hasOwn(en, text) ? en[text]! : text
  return translated.replace(/\{(\w+)\}/g, (match, key: string) => String(params[key] ?? match))
}

/** Locale used to format numbers and dates, and to sort. */
export const intlLocale = () => (language.value === 'fr' ? 'fr-FR' : 'en-GB')

export function setLanguage(value: Language) {
  language.value = value
  try {
    localStorage.setItem(storageKey, value)
  } catch {
    /* Storage unavailable: the choice is only kept in memory. */
  }
}

/** Restores the saved choice, otherwise follows the browser language. */
export function restoreLanguage() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(storageKey)
  } catch {
    /* Storage unavailable. */
  }
  language.value = languages.includes(saved as Language)
    ? (saved as Language)
    : window.navigator.languages?.[0]?.startsWith('fr')
      ? 'fr'
      : 'en'
}
