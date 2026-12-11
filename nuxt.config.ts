import { siteOrigin } from './shared/utils/public-site'
import { privatePageRule } from './shared/utils/search-indexing'

// The pilot origin is explicit and can be overridden for another deployment.
const publicOrigin = siteOrigin(process.env.NUXT_PUBLIC_SITE_URL || process.env.NUXT_SITE_URL || 'https://srv44139-206152.vps.etecsa.cu', process.env.NODE_ENV === 'development')

export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/image',
    '@nuxt/ui',
    '@nuxt/content',
    '@vueuse/nuxt'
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
      rankupGoogleEnabled: false,
      siteUrl: publicOrigin,
      rankupMetricsEnabled: true
    }
  },

  routeRules: {
    '/forgot-password': { prerender: false },
    '/reset-password': { prerender: false, headers: { ...privatePageRule.headers, 'referrer-policy': 'no-referrer' } },
    '/auth/invite': { prerender: false, headers: { ...privatePageRule.headers, 'referrer-policy': 'no-referrer' } },
    '/dashboard': privatePageRule,
    '/enrollment': privatePageRule,
    '/grades': privatePageRule,
    '/ranking': privatePageRule,
    '/account': privatePageRule,
    '/academic-subjects': privatePageRule,
    '/catalog': privatePageRule,
    '/classrooms': privatePageRule,
    '/account-invitations': privatePageRule,
    '/reviewers': privatePageRule,
    '/reviewers/*': privatePageRule,
    '/reviewers/invitations/*': privatePageRule,
    '/classrooms/*': privatePageRule,
    '/municipal-ranking': privatePageRule,
    '/school-rankings': privatePageRule,
    '/territorial-catalog': privatePageRule,
    '/territorial-catalog/escuelas/*': privatePageRule,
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

  prerender: {
    routes: publicOrigin ? ['/'] : [],
    crawlLinks: Boolean(publicOrigin)
  }
})
