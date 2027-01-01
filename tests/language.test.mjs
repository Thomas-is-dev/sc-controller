import test from 'node:test'
import assert from 'node:assert/strict'
import { load, storage, stubGlobals } from './helpers.mjs'

const { t: translate, language, setLanguage, restoreLanguage, intlLocale } = load('i18n/index')

const browser = (locale) => ({ navigator: { languages: [locale] } })

test('texts are translated and parameters filled in', (t) => {
  stubGlobals(t, { localStorage: storage() })
  setLanguage('fr')
  assert.equal(translate('Profil « {name} » activé.', { name: 'A' }), 'Profil « A » activé.')
  setLanguage('en')
  assert.notEqual(translate('Par défaut'), 'Par défaut')
  assert.equal(translate('Unknown {missing}'), 'Unknown {missing}')
  assert.equal(translate('constructor'), 'constructor')
  assert.equal(intlLocale(), 'en-GB')
})

test('the saved language wins over the browser language', (t) => {
  stubGlobals(t, { localStorage: storage({ language: 'en' }), window: browser('fr-FR') })
  restoreLanguage()
  assert.equal(language.value, 'en')
})

test('without a valid saved language, the browser language is used', (t) => {
  stubGlobals(t, { localStorage: storage({ language: 'de' }), window: browser('fr-CA') })
  restoreLanguage()
  assert.equal(language.value, 'fr')
  window.navigator.languages = ['de-DE']
  restoreLanguage()
  assert.equal(language.value, 'en')
})
