// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/image',
    '@nuxt/ui',
    '@nuxt/content',
    '@vueuse/nuxt',
    'nuxt-og-image'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  content: {
    experimental: {
      sqliteConnector: 'native'
    }
  },

  ui: {
    eslint: {
      ignore: ['^stars$', '^star-layer$', '^star$'],
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  runtimeConfig: {
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
    rankupInvitationSecret: '',
    rankupRecoverySigningKey: '',
    rankupAppOrigin: process.env.NODE_ENV === 'development' ? 'http://localhost:3305' : '',
    public: {
      rankupGoogleEnabled: false
    }
  },

  routeRules: {
    '/forgot-password': { prerender: false },
    '/reset-password': { prerender: false, headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' } },
    '/auth/invite': { prerender: false, headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' } },
    '/dashboard': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/enrollment': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/grades': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/ranking': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/account': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/academic-subjects': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/catalog': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/classrooms': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/account-invitations': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/reviewers': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/reviewers/*': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/reviewers/invitations/*': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/classrooms/*': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/municipal-ranking': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/school-rankings': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/territorial-catalog': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/territorial-catalog/escuelas/*': { prerender: false, headers: { 'cache-control': 'private, no-store' } },
    '/docs': { redirect: '/docs/getting-started', prerender: false }
  },

  compatibilityDate: '2026-06-30',

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  ogImage: {
    zeroRuntime: true
  },

  prerender: {
    routes: [
      '/'
    ],
    crawlLinks: true
  }
})
