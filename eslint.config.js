import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import globals from 'globals'
import prettier from 'eslint-config-prettier'

export default tseslint.config(
  {
    ignores: ['.nuxt/**', '.nuxt-build/**', '.output/**', 'node_modules/**', 'dist/**', 'coverage/**'],
  },

  js.configs.recommended,

  ...tseslint.configs.recommended,

  ...vue.configs['flat/recommended'],

  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
  },

  {
    files: ['**/*.{js,mjs,ts,vue}'],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,

        ref: 'readonly',
        computed: 'readonly',
        reactive: 'readonly',
        watch: 'readonly',
        onMounted: 'readonly',
        onBeforeUnmount: 'readonly',
        useFetch: 'readonly',
        useRuntimeConfig: 'readonly',
        useWakeLock: 'readonly',
        $fetch: 'readonly',

        defineEventHandler: 'readonly',
        readBody: 'readonly',
        getHeader: 'readonly',
        createError: 'readonly',
      },
    },

    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/first-attribute-linebreak': 'off',
      'vue/html-closing-bracket-newline': 'off',

      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  prettier,
)
