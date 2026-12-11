<script setup lang="ts">
import { progressPercent } from '../../shared/utils/dashboard-home'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Inicio · RankUp', titleTemplate: '%s', robots: 'noindex' })

const { data, error, refresh, status } = await useFetch('/api/dashboard')
const toast = useToast()
const number = new Intl.NumberFormat('es')

watch(error, (cause) => {
  if (cause) toast.add({ title: 'No se pudo cargar tu inicio.', color: 'error' })
})
onMounted(() => {
  if (error.value) toast.add({ title: 'No se pudo cargar tu inicio.', color: 'error' })
})

const metrics = computed(() => {
  const summary = data.value
  if (!summary) return []
  if (summary.role === 'admin') return [{
    label: 'Aulas gestionadas', value: summary.classrooms, icon: 'i-lucide-school'
  }, {
    label: 'Matrículas abiertas', value: summary.open, icon: 'i-lucide-door-open'
  }, {
    label: 'Aulas sin supervisor', value: summary.withoutReviewer, icon: 'i-lucide-user-round-x'
  }, {
    label: 'Rankings publicados', value: summary.published, icon: 'i-lucide-trophy'
  }]
  if (summary.role === 'reviewer') return [{
    label: 'Aulas asignadas', value: summary.classrooms, icon: 'i-lucide-school'
  }, {
    label: 'Solicitudes por revisar', value: summary.pendingEnrollment, icon: 'i-lucide-inbox'
  }, {
    label: 'Notas por certificar', value: summary.pendingGrades, icon: 'i-lucide-clipboard-check'
  }]
  if (summary.role === 'student' && summary.active) return [{
    label: 'Evaluaciones del período', value: summary.active.exams, icon: 'i-lucide-notebook-pen'
  }, {
    label: 'Notas certificadas', value: summary.active.certified, icon: 'i-lucide-badge-check'
  }, {
    label: 'Notas en revisión', value: summary.active.waiting, icon: 'i-lucide-clock-3'
  }]
  return []
})
const roleCopy = {
  admin: { label: 'Administración', title: 'Resumen académico', detail: 'Revisa la cobertura de supervisores, las matrículas abiertas y la publicación de rankings.' },
  reviewer: { label: 'Supervisión', title: 'Tu bandeja académica', detail: 'Consulta qué queda por atender en las aulas que tienes asignadas.' },
  student: { label: 'Alumno', title: 'Tu progreso académico', detail: 'Sigue tu vinculación al aula y las evaluaciones certificadas de tu período.' },
  unassigned: { label: 'Primeros pasos', title: 'Bienvenido a RankUp', detail: 'Tu cuenta aún no tiene un rol académico. Puedes solicitar la vinculación al aula que te asignó tu escuela o esperar a que un administrador te asigne un aula como supervisor.' }
} as const
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <UButton
      v-if="error"
      icon="i-lucide-refresh-cw"
      variant="soft"
      :loading="status === 'pending'"
      @click="refresh()"
    >
      Volver a cargar mi inicio
    </UButton>
    <p
      v-else-if="!data"
      role="status"
      class="text-muted"
    >
      Preparando tu inicio…
    </p>
    <template v-else>
      <UCard
        v-if="data.role !== 'student' || data.active"
        variant="subtle"
      >
        <p class="text-sm font-medium text-primary">
          {{ roleCopy[data.role].label }}
        </p>
        <h1 class="mt-2 text-2xl font-semibold text-highlighted sm:text-3xl">
          {{ roleCopy[data.role].title }}
        </h1>
        <p class="mt-2 max-w-2xl text-muted">
          {{ roleCopy[data.role].detail }}
        </p>
        <div
          v-if="data.role === 'unassigned'"
          class="mt-4 flex flex-wrap gap-3"
        >
          <UButton
            to="/enrollment"
            icon="i-lucide-school"
          >
            Confirmar mi aula
          </UButton>
          <UButton
            to="/account"
            variant="ghost"
            color="neutral"
          >
            Mi perfil
          </UButton>
        </div>
      </UCard>
      <UCard
        v-if="data.role === 'student' && !data.active"
        variant="subtle"
      >
        <template v-if="data.pendingEnrollment">
          <UBadge
            color="warning"
            variant="subtle"
            icon="i-lucide-clock-3"
          >
            En revisión
          </UBadge>
          <h1 class="mt-2 text-2xl font-semibold text-highlighted sm:text-3xl">
            Tu solicitud está en revisión
          </h1>
          <p class="mt-2 max-w-2xl text-muted">
            Un supervisor del aula revisará tu solicitud. No necesitas enviarla de nuevo. En Mi aula podrás consultar la decisión.
          </p>
        </template>
        <template v-else>
          <p class="text-sm font-medium text-primary">
            Antes de empezar
          </p>
          <h1 class="mt-2 text-2xl font-semibold text-highlighted sm:text-3xl">
            Bienvenido a RankUp
          </h1>
          <p class="mt-2 max-w-2xl text-muted">
            RankUp te ayuda a seguir tus evaluaciones. Para empezar, confirma el aula que ya te asignó tu escuela.
          </p>
          <ol class="mt-4 list-decimal space-y-2 pl-5 text-sm text-toned">
            <li>Abre Mi aula y elige tu escuela, grado y aula.</li>
            <li>Envía la solicitud y espera la revisión del supervisor.</li>
            <li>Cuando se apruebe, aquí verás tus evaluaciones y el avance de tus notas.</li>
          </ol>
        </template>
        <UButton
          to="/enrollment"
          icon="i-lucide-school"
          class="mt-5"
        >
          {{ data.pendingEnrollment ? 'Ver mi solicitud' : 'Ir a Mi aula' }}
        </UButton>
      </UCard>

      <section
        v-if="metrics.length"
        aria-label="Indicadores del rol"
        class="grid gap-4 sm:grid-cols-2"
        :class="data.role === 'admin' ? 'xl:grid-cols-4' : 'lg:grid-cols-3'"
      >
        <UCard
          v-for="metric in metrics"
          :key="metric.label"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-sm font-medium text-muted">
                {{ metric.label }}
              </h2>
              <p class="mt-1 text-3xl font-semibold tabular-nums text-highlighted">
                {{ number.format(metric.value) }}
              </p>
            </div>
            <UIcon
              :name="metric.icon"
              class="size-5 shrink-0 text-primary"
            />
          </div>
        </UCard>
      </section>

      <UCard v-if="data.role === 'admin'">
        <h2 class="text-lg font-semibold">
          Cobertura de supervisores
        </h2>
        <p
          v-if="data.classrooms"
          class="my-2 text-sm text-muted"
        >
          {{ data.classrooms - data.withoutReviewer }} de {{ data.classrooms }} aulas tienen al menos un supervisor activo.
        </p>
        <UProgress
          v-if="data.classrooms"
          :model-value="progressPercent(data.classrooms - data.withoutReviewer, data.classrooms)"
          aria-label="Porcentaje de aulas con supervisor"
        />
        <p
          v-else
          class="mt-2 text-sm text-muted"
        >
          Todavía no hay aulas gestionadas para medir la cobertura.
        </p>
        <p
          v-if="data.limited || data.rankingSampleLimited"
          class="mt-3 text-sm text-muted"
        >
          Los indicadores se calculan sobre los registros mostrados por administración, hasta 100 aulas y 100 rankings.
        </p>
        <div class="mt-4 flex flex-wrap gap-3">
          <UButton to="/classrooms">
            Gestionar aulas
          </UButton>
          <UButton
            to="/school-rankings"
            color="neutral"
            variant="outline"
          >
            Gestionar rankings
          </UButton>
        </div>
      </UCard>

      <UCard v-else-if="data.role === 'reviewer'">
        <h2 class="text-lg font-semibold">
          Trabajo pendiente
        </h2>
        <p class="mt-2 text-sm text-muted">
          {{ !data.classrooms ? 'Aún no tienes aulas asignadas.' : data.pendingEnrollment || data.pendingGrades ? 'Abre la bandeja que quieras atender primero.' : 'No tienes solicitudes ni notas pendientes.' }}
        </p>
        <div
          v-if="data.pendingEnrollment + data.pendingGrades > 0"
          class="mt-3 space-y-1"
        >
          <p class="text-sm text-muted">
            Matrículas: {{ data.pendingEnrollment }} · Notas: {{ data.pendingGrades }}
          </p>
          <UProgress
            :model-value="progressPercent(data.pendingEnrollment, data.pendingEnrollment + data.pendingGrades)"
            aria-label="Proporción de solicitudes de matrícula en la bandeja"
          />
        </div>
        <div
          v-if="data.classrooms"
          class="mt-4 flex flex-wrap gap-3"
        >
          <UButton to="/enrollment">
            Revisar matrículas
          </UButton>
          <UButton
            to="/grades"
            variant="outline"
            color="neutral"
          >
            Notas por revisar
          </UButton>
        </div>
      </UCard>

      <UCard v-else-if="data.role === 'student' && data.active">
        <h2 class="text-lg font-semibold">
          Certificación del período
        </h2>
        <p class="mt-2 text-sm text-muted">
          {{ data.active.school }} · {{ data.active.grade }} · {{ data.active.classroom }} · {{ data.active.period }}
        </p>
        <p class="my-2 text-sm text-muted">
          {{ data.active.exams ? data.active.certified + ' de ' + data.active.exams + ' evaluaciones certificadas.' : 'Todavía no hay evaluaciones programadas.' }}
        </p>
        <UProgress
          v-if="data.active.exams"
          :model-value="progressPercent(data.active.certified, data.active.exams)"
          aria-label="Progreso de certificación"
        />
        <p
          v-if="data.pendingEnrollment"
          class="mt-2 text-sm text-muted"
        >
          Tienes otra solicitud en revisión. Tu aula actual no cambia mientras esperas.
        </p>
        <div class="mt-4 flex flex-wrap gap-3">
          <UButton to="/grades">
            Ver mis notas
          </UButton>
          <UButton
            to="/ranking"
            color="neutral"
            variant="outline"
          >
            Consultar ranking
          </UButton>
        </div>
      </UCard>
    </template>
  </div>
</template>
