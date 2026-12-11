<script setup lang="ts">
const githubProfile = 'https://github.com/lebauzagit'
const description = 'Conoce a Luis Enrique Bauza, creador de RankUp, y explora sus proyectos en GitHub.'

usePublicSeo()

useSeoMeta({
  title: 'Acerca de RankUp',
  description,
  ogTitle: 'Acerca de RankUp',
  ogDescription: description
})

const projects = [{
  title: 'Portafolio profesional',
  description: 'Sitio bilingüe en Astro que reúne proyectos de desarrollo web y fotografía.',
  icon: 'i-lucide-panels-top-left',
  to: `${githubProfile}/lebauzagit-portfolio-integrado`
}, {
  title: 'Taller DB',
  description: 'Ejercicios con Vue y TypeScript para practicar filtros reactivos, persistencia local y actualizaciones optimistas con TanStack DB.',
  icon: 'i-lucide-database',
  to: `${githubProfile}/tanstackDB`
}, {
  title: 'React Email Starter',
  description: 'Plantilla para diseñar y previsualizar correos en el navegador sin enviarlos durante el desarrollo.',
  icon: 'i-lucide-mail',
  to: `${githubProfile}/react-email-starter`
}]
</script>

<template>
  <UContainer class="space-y-10 py-10 sm:space-y-14 sm:py-16">
    <section
      aria-labelledby="about-title"
      class="relative isolate grid items-center gap-7 overflow-hidden rounded-3xl border border-default bg-elevated/30 p-6 sm:grid-cols-[minmax(0,1fr)_12rem] sm:gap-8 sm:p-9 lg:grid-cols-[minmax(0,1fr)_16rem] lg:p-12"
    >
      <div
        class="pointer-events-none absolute -end-20 -top-24 -z-10 size-96 rounded-full bg-primary/10 blur-3xl"
        aria-hidden="true"
      />
      <div class="space-y-5">
        <UBadge
          label="Creador de RankUp"
          color="primary"
          variant="soft"
        />
        <h1
          id="about-title"
          class="text-3xl font-bold tracking-tight text-highlighted sm:text-4xl lg:text-5xl"
        >
          Luis Enrique Bauza
        </h1>
        <div class="max-w-xl space-y-3 text-base/7 text-muted">
          <p>Soy desarrollador de software. Trabajo en aplicaciones web, APIs y herramientas para simplificar tareas cotidianas.</p>
          <p>Creé RankUp para responder una pregunta sencilla: «¿Cómo voy en el curso?». Quería que los estudiantes pudieran seguir sus avances y que sus supervisores tuvieran un lugar para revisar y certificar las notas.</p>
        </div>
        <UButton
          label="Ver perfil en GitHub"
          icon="i-simple-icons-github"
          :to="githubProfile"
          external
          color="neutral"
          variant="outline"
        />
      </div>

      <div class="relative order-first w-36 max-w-full pb-2 sm:order-none sm:w-full">
        <div
          aria-hidden="true"
          class="absolute inset-y-2 start-2 w-full -z-10 rounded-2xl border border-primary/30 bg-primary/5"
        />
        <img
          src="/images/about/luis-bauza.webp"
          alt="Retrato de Luis Enrique Bauza"
          width="460"
          height="460"
          class="aspect-square w-full rounded-2xl object-cover ring ring-default"
        >
        <div
          aria-hidden="true"
          class="absolute end-3 bottom-1 flex h-10 items-end gap-0.5 rounded-lg border border-default bg-default p-2 shadow-sm"
        >
          <span class="h-1.5 w-1.5 rounded-sm bg-primary/30" />
          <span class="h-2.5 w-1.5 rounded-sm bg-primary/50" />
          <span class="h-3.5 w-1.5 rounded-sm bg-primary/70" />
          <span class="h-5 w-1.5 rounded-sm bg-primary" />
        </div>
      </div>
    </section>

    <section aria-labelledby="projects-title">
      <h2
        id="projects-title"
        class="text-2xl font-semibold text-highlighted"
      >
        Proyectos en GitHub
      </h2>
      <p class="mt-2 mb-5 text-muted">
        Tres proyectos públicos: un portafolio, un taller de datos y una herramienta para diseñar correos.
      </p>
      <UPageGrid class="sm:grid-cols-2 lg:grid-cols-3">
        <UPageCard
          v-for="project in projects"
          :key="project.to"
          v-bind="project"
          external
          :ui="{ leadingIcon: 'size-5 text-primary' }"
        />
      </UPageGrid>
    </section>
  </UContainer>
</template>
