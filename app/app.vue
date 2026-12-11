<script setup lang="ts">
import { routeRobots } from '../shared/utils/search-indexing'

const colorMode = useColorMode()
const route = useRoute()

const color = computed(() => colorMode.value === 'dark' ? '#020618' : 'white')

useHead({
  meta: [
    { charset: 'utf-8' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    { key: 'theme-color', name: 'theme-color', content: color }
  ],
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: '/rankup-icon.svg' }
  ],
  htmlAttrs: {
    lang: 'es'
  }
})

useSeoMeta({
  titleTemplate: '%s · RankUp',
  twitterCard: 'summary_large_image',
  robots: () => routeRobots(route.meta)
})

const { data: navigation } = await useAsyncData('navigation', () => queryCollectionNavigation('docs'), {
  transform: data => data.find(item => item.path === '/docs')?.children || []
})
const files = useHelpSearch()

provide('navigation', navigation)
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator />
    <AuthFeedback />

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>

    <ClientOnly v-if="route.meta.layout !== 'dashboard'">
      <LazyUContentSearch
        :files="files"
        :navigation="navigation"
        :links="navLinks"
        :fuse="{ resultLimit: 42 }"
      />
    </ClientOnly>
  </UApp>
</template>
