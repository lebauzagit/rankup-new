<script setup lang="ts">
const { data: page } = await useAsyncData('index', () => queryCollection('index').first())

const title = 'RankUp · Sigue tu progreso escolar'
const description = page.value?.description
const shareImage = '/images/social/rankup-progreso-oscuro-1200x630.jpg'
const shareImageAlt = 'Panel de alumno de RankUp en modo oscuro, con datos ficticios.'

useSeoMeta({
  titleTemplate: '%s',
  title,
  description,
  ogTitle: title,
  ogDescription: description,
  ogImage: shareImage,
  ogImageAlt: shareImageAlt,
  ogImageType: 'image/jpeg',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  twitterImage: shareImage,
  twitterImageAlt: shareImageAlt
})
</script>

<template>
  <div v-if="page">
    <UPageHero
      :description="page.description"
      :links="page.hero.links"
      :ui="{ container: 'py-14 sm:py-20 lg:py-24', headline: 'mb-5' }"
    >
      <template #top>
        <HeroBackground aria-hidden="true" />
      </template>

      <template #headline>
        <UBadge
          color="primary"
          variant="soft"
          icon="i-lucide-graduation-cap"
        >
          {{ page.hero.eyebrow }}
        </UBadge>
      </template>

      <template #title>
        Sigue tu <span class="text-primary">progreso escolar</span>
      </template>

      <div class="mx-auto max-w-4xl rounded-2xl border border-default bg-elevated/50 px-4 py-3 text-left shadow-sm sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
          <span class="font-medium text-highlighted">Así se ve tu inicio</span>
          <UBadge
            color="neutral"
            variant="subtle"
          >
            Datos ficticios
          </UBadge>
        </div>
        <HelpScreenshot
          light="/images/help/alumno-inicio-light.jpg"
          dark="/images/help/alumno-inicio-dark.jpg"
          alt="Panel de alumno: evaluaciones del período, notas certificadas, notas en revisión y avance de certificación."
          :width="1152"
          :height="496"
          caption="Ejemplo de Mirador del Alba. La barra indica cuántas evaluaciones fueron certificadas, no tu promedio ni tu posición."
          class="my-4"
        />
      </div>
    </UPageHero>

    <UPageSection
      id="roles"
      :title="page.roles.title"
      :description="page.roles.description"
      :ui="{ container: 'pt-8 pb-16 sm:pt-12 sm:pb-20' }"
    >
      <UPageGrid class="md:grid-cols-3">
        <UPageCard
          v-for="role in page.roles.items"
          :key="role.title"
          :title="role.title"
          :description="role.description"
          :icon="role.icon"
          :to="role.to"
          :ui="{ leadingIcon: 'size-5 text-primary' }"
        />
      </UPageGrid>
    </UPageSection>

    <UContainer class="pb-16 sm:pb-20">
      <UPageCTA
        v-bind="page.cta"
        variant="subtle"
      />
    </UContainer>
  </div>
</template>
