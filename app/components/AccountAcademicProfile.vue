<script setup lang="ts">
const { data, status, error, refresh } = useFetch('/api/account/academic', { server: false })
</script>

<template>
  <UCard
    id="datos-academicos"
    class="scroll-mt-4"
  >
    <template #header>
      <h2 class="text-lg font-semibold">
        Datos académicos
      </h2>
    </template>
    <div
      v-if="error"
      class="space-y-2"
    >
      <p class="text-sm text-muted">
        No se pudieron cargar tus datos académicos.
      </p>
      <UButton
        variant="outline"
        @click="refresh()"
      >
        Reintentar
      </UButton>
    </div>
    <p
      v-else-if="status === 'pending' || status === 'idle'"
      class="text-sm text-muted"
      role="status"
    >
      Cargando datos académicos…
    </p>
    <p
      v-else-if="!data?.items.length"
      class="text-sm text-muted"
    >
      Aún no tienes matrículas ni aulas asignadas.
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="item in data.items"
        :key="item.classroomId"
        class="space-y-3 py-4 first:pt-0 last:pb-0"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-medium">
            {{ item.school }}
          </h3>
          <UBadge
            :color="item.status === 'pending' ? 'warning' : 'neutral'"
            variant="subtle"
          >
            {{ item.role === 'reviewer' ? 'Supervisor' : item.status === 'pending' ? 'Matrícula pendiente' : 'Matrícula aprobada' }}
          </UBadge>
        </div>
        <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-muted">
              Provincia
            </dt>
            <dd>{{ item.province ?? 'Sin vincular al catálogo' }}</dd>
          </div>
          <div>
            <dt class="text-muted">
              Municipio
            </dt>
            <dd>{{ item.municipality ?? 'Sin vincular al catálogo' }}</dd>
          </div>
          <div>
            <dt class="text-muted">
              Grado y aula
            </dt>
            <dd>{{ item.grade }} · {{ item.classroom }}</dd>
          </div>
          <div>
            <dt class="text-muted">
              Período
            </dt>
            <dd>{{ item.period }}</dd>
          </div>
          <div
            v-if="item.role === 'student'"
            class="sm:col-span-2"
          >
            <dt class="text-muted">
              Supervisión del aula
            </dt>
            <dd v-if="item.status === 'pending'">
              Disponible al aprobarse tu matrícula.
            </dd>
            <dd v-else-if="!item.supervisors.length">
              Sin supervisor activo.
            </dd>
            <dd v-else>
              <ul class="list-inside list-disc">
                <li
                  v-for="(supervisor, index) in item.supervisors"
                  :key="index"
                >
                  {{ supervisor.name ?? 'Supervisor asignado (sin nombre registrado)' }}
                </li>
              </ul>
            </dd>
          </div>
        </dl>
      </li>
    </ul>
    <p
      v-if="data?.hasMore"
      class="mt-4 text-sm text-muted"
    >
      Se muestran tus 100 matrículas o aulas más recientes.
    </p>
  </UCard>
</template>
