<script setup lang="ts">
const props = withDefaults(defineProps<{
  light: string
  dark: string
  alt: string
  width: number
  height: number
  caption?: string
  loading?: 'lazy' | 'eager'
  fetchpriority?: 'auto' | 'high' | 'low'
}>(), { loading: 'lazy', fetchpriority: 'auto' })

const colorMode = useColorMode()
const mounted = ref(false)

onMounted(() => {
  mounted.value = true
})

const source = computed(() => mounted.value && colorMode.value === 'dark' ? props.dark : props.light)
</script>

<template>
  <figure
    class="my-6"
    :aria-label="caption"
  >
    <img
      :src="source"
      :alt="alt"
      :width="width"
      :height="height"
      :loading="loading"
      :fetchpriority="fetchpriority"
      decoding="async"
      class="block h-auto w-full rounded-lg border border-default"
    >
    <figcaption
      v-if="caption"
      class="mt-2 text-sm text-muted"
    >
      {{ caption }}
    </figcaption>
  </figure>
</template>
