export default defineNuxtConfig({
  compatibilityDate: '2025-07-01',

  devtools: {
    enabled: true,
  },

  css: ['~/assets/css/app.css'],

  $production: {
    buildDir: '.nuxt-build',
  },

  app: {
    head: {
      title: 'Star Citizen Controller — Connexion télémétrie',
      meta: [
        {
          name: 'description',
          content: 'Connexion locale à la télémétrie Star Citizen.',
        },
        {
          name: 'theme-color',
          content: '#0a0e13',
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
