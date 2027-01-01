export default defineNuxtConfig({
  compatibilityDate: '2025-07-01',

  devtools: {
    enabled: true,
  },

  css: ['~/assets/css/app.css'],

  $production: {
    buildDir: '.nuxt-build',
  },

  nitro: {
    storage: {
      'world-cache': { driver: 'fsLite', base: './.data/world-cache' },
    },
  },

  app: {
    head: {
      meta: [
        {
          name: 'description',
          content: 'Connexion à la télémétrie Star Citizen.',
        },
        {
          name: 'theme-color',
          content: '#0a0e13',
        },
      ],
      // Nuxt decodes its payload before plugins run, so older tablets need this in the head.
      script: [
        {
          innerHTML:
            "if (!Object.hasOwn) Object.defineProperty(Object, 'hasOwn', { value: function (object, key) { return Object.prototype.hasOwnProperty.call(object, key) }, configurable: true, writable: true })",
        },
      ],
    },
  },

  runtimeConfig: {
    public: {
      SC_IP: process.env.SC_IP,
      SC_PORT: process.env.SC_PORT,
      SC_PASSPHRASE: process.env.SC_PASSPHRASE,
    },
    algoliaApiKey: '',
  },

  hooks: {
    'vite:extendConfig'(config) {
      const cssOptions = config.css as Record<string, unknown> | undefined
      const css = cssOptions?.devSourcemap
      if (typeof css !== 'boolean') return
      Object.assign(config, {
        dev: { ...config.dev, sourcemap: { css } },
      })
      delete cssOptions!.devSourcemap
    },
  },
})
