import { baseCsp } from './server/utils/contentSecurity'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  experimental: { componentIslands: false },
  modules: ['@nuxt/eslint'],
  vite: {
    plugins: [
      {
        // Remove once Nuxt's Vite builder uses dev.sourcemap.css for both builds.
        name: 'nuxt-css-sourcemap-compat',
        config(config) {
          if (config.css?.devSourcemap === undefined) return
          const css = config.css.devSourcemap
          delete config.css.devSourcemap
          const sourcemap = config.dev?.sourcemap
          if (typeof sourcemap !== 'boolean' && sourcemap?.css === undefined) {
            return { dev: { sourcemap: { css } } }
          }
        },
      },
    ],
  },
  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },
  typescript: {
    strict: true,
  },
  css: ['~/assets/main.css', '~/assets/editor-page.css'],
  app: {
    head: {
      title: 'merMDitor - Markdown Editor with Mermaid & LaTeX',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: 'A simple Markdown editor with Mermaid diagrams and LaTeX math support',
        },
      ],
      // CDN resources removed - KaTeX and Prism.js are now loaded dynamically via NPM packages
      // This improves FCP by eliminating render-blocking CSS
      link: [],
      script: [],
    },
  },
  nitro: {
    routeRules: {
      '/**': {
        headers: {
          'Content-Security-Policy': baseCsp,
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'X-XSS-Protection': '1; mode=block',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
        },
      },
    },
  },
})
