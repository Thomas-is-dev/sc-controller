import type { H3Event } from 'h3'
import { en } from '../../i18n/en'

export function serverMessage(event: H3Event, text: string) {
  return getHeader(event, 'x-app-language')?.toLowerCase() === 'en' && Object.hasOwn(en, text) ? en[text]! : text
}
