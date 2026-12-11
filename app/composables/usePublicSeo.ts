import { publicPageUrl, siteOrigin } from '../../shared/utils/public-site'

export function usePublicSeo() {
  const config = useRuntimeConfig()
  const route = useRoute()
  // Serialize only the validated public origin, never the private config.
  const origin = useState('rankup-public-origin', () => siteOrigin(
    config.public.siteUrl || (import.meta.server ? config.rankupAppOrigin : ''),
    import.meta.dev
  ))
  const canonical = computed(() => publicPageUrl(origin.value, route.path))
  const image = computed(() => origin.value ? origin.value + '/images/social/rankup-progreso-oscuro-1200x630.jpg' : undefined)

  useHead(() => ({
    link: canonical.value ? [{ key: 'canonical', rel: 'canonical', href: canonical.value }] : []
  }))
  useSeoMeta({
    ogUrl: () => canonical.value,
    ogType: 'website',
    ogLocale: 'es_ES',
    ogSiteName: 'RankUp',
    ogImage: () => image.value,
    twitterImage: () => image.value,
    ogImageType: 'image/jpeg',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: 'Panel de alumno de RankUp con datos ficticios.',
    twitterImageAlt: 'Panel de alumno de RankUp con datos ficticios.'
  })
}
