import { publicPagePath } from '../../shared/utils/public-site'
import type { SiteMetric } from '../../shared/metrics'

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.dev || useRuntimeConfig().public.rankupMetricsEnabled !== true) return
  if (navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return

  const router = useRouter()
  const device = window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop'
  const initialPage = publicPagePath(window.location.pathname)
  let documentUnchanged = true
  let lastPage: string | undefined

  const report = (metric: SiteMetric) => {
    void fetch('/api/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metric),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true
    }).catch(() => { /* Measurement must never interrupt navigation. */ })
  }
  const pageview = () => {
    const page = publicPagePath(router.currentRoute.value.path)
    if (page && page !== lastPage) report({ type: 'pageview', page, device })
    lastPage = page
  }
  nuxtApp.hook('page:finish', pageview)
  nuxtApp.hook('app:mounted', () => {
    pageview()
    router.afterEach((to, from) => {
      if (to.path !== from.path) documentUnchanged = false
    })
    if (!initialPage) return
    void import('web-vitals').then(({ onLCP, onINP, onCLS }) => {
      const reportVital = (metric: { name: 'LCP' | 'INP' | 'CLS', value: number, id: string }) => {
        // Core Web Vitals describe a document, not a Nuxt soft navigation.
        if (documentUnchanged) report({ type: 'vital', page: initialPage, device, name: metric.name, value: metric.value, id: metric.id })
      }
      onLCP(reportVital)
      onINP(reportVital)
      onCLS(reportVital)
    }).catch(() => { /* Optional telemetry must not affect the application. */ })
  })
})
