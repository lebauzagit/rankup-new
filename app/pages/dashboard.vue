<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Inicio · RankUp', titleTemplate: '%s', robots: 'noindex' })

const modules = [{
  title: 'Matrícula',
  to: '/enrollment',
  icon: 'i-lucide-school',
  description: 'Solicita un aula. El responsable acreditado revisará la solicitud.'
}, {
  title: 'Notas',
  to: '/grades',
  icon: 'i-lucide-clipboard-check',
  description: 'Registra tus notas parciales como borradores privados.'
}, {
  title: 'Ranking oficial',
  to: '/ranking',
  icon: 'i-lucide-trophy',
  description: 'Compite con un alias. Solo apareces en la tabla oficial cuando se certifican todos tus exámenes del período.'
}]
</script>

<template>
  <div class="space-y-6">
    <UCard variant="subtle">
      <div class="space-y-3">
        <p class="text-sm font-medium text-primary">
          Área académica
        </p>
        <h1 class="text-2xl font-semibold text-highlighted sm:text-3xl">
          Bienvenido a RankUp
        </h1>
        <p class="max-w-2xl text-muted">
          Aquí podrás elegir tu aula, seguir la certificación de tus notas y consultar tu posición.
          Ya puedes enviar una solicitud de matrícula.
        </p>
        <UButton
          to="/enrollment"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-arrow-right"
        >
          Ir a Matrícula
        </UButton>
      </div>
    </UCard>

    <section
      aria-labelledby="academic-modules-title"
      class="space-y-3"
    >
      <h2
        id="academic-modules-title"
        class="text-lg font-semibold"
      >
        Módulos académicos
      </h2>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <UCard
          v-for="item in modules"
          :key="item.title"
        >
          <div class="flex items-start justify-between gap-2">
            <UIcon
              :name="item.icon"
              class="size-6 text-primary"
            />
            <UBadge
              :color="item.to ? 'success' : 'neutral'"
              variant="subtle"
            >
              {{ item.to ? 'Disponible' : 'Aún no disponible' }}
            </UBadge>
          </div>
          <h3 class="mt-3 font-semibold">
            {{ item.title }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ item.description }}
          </p>
        </UCard>
      </div>
    </section>
  </div>
</template>
