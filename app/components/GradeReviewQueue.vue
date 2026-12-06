<script setup lang="ts">
import type { GradeReviewItem } from '../../shared/types/certification'

const { data, status, error, refresh } = useFetch('/api/grades/review', { server: false })
const selected = ref<GradeReviewItem>()
const decision = ref<'certified' | 'returned'>('certified')
const reason = ref('')
const busy = ref(false)
const open = ref(false)
const notice = ref('')
const failure = ref('')
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

function select(item: GradeReviewItem, next: 'certified' | 'returned') {
  selected.value = item
  decision.value = next
  reason.value = ''
  open.value = true
}

async function decide() {
  if (!selected.value || busy.value || (decision.value === 'returned' && !reason.value.trim())) return
  busy.value = true
  notice.value = ''
  failure.value = ''
  try {
    await $fetch('/api/grades/review', {
      method: 'POST',
      body: decision.value === 'returned'
        ? { id: selected.value.id, status: 'returned', reason: reason.value.trim() }
        : { id: selected.value.id, status: 'certified' }
    })
    open.value = false
    notice.value = decision.value === 'returned' ? 'Nota devuelta para corregir.' : 'Nota certificada.'
    await refresh()
  } catch (cause) {
    if ((cause as { statusCode?: number }).statusCode === 404) {
      open.value = false
      failure.value = 'La solicitud ya no está disponible para revisión.'
      await refresh()
    } else {
      failure.value = 'No se pudo guardar la decisión. Intenta nuevamente.'
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UAlert
    v-if="error"
    color="warning"
    title="No se pudo comprobar la bandeja de revisión."
  />
  <UCard v-if="data?.canReview">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="font-semibold">
          Notas por revisar
        </h2>
        <UButton
          color="neutral"
          variant="outline"
          :loading="status === 'pending'"
          @click="refresh()"
        >
          Actualizar bandeja
        </UButton>
      </div>
    </template>
    <UAlert
      v-if="notice"
      class="mb-3"
      color="success"
      :title="notice"
      role="status"
    />
    <UAlert
      v-if="failure && !open"
      class="mb-3"
      color="error"
      :title="failure"
      role="alert"
    />
    <p v-if="!data.items.length">
      No hay notas pendientes de tus aulas.
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="item in data.items"
        :key="item.id"
        class="space-y-2 py-4"
      >
        <h3 class="font-semibold text-highlighted">
          {{ item.enrollment.student_name ?? 'Nombre no registrado' }}
        </h3>
        <p class="font-medium">
          {{ item.exam?.subject_label }} · {{ item.exam?.exam_label }}: {{ number.format(item.score) }} / {{ number.format(item.max_score) }}
        </p>
        <p class="text-sm text-muted">
          {{ item.enrollment.classroom.school_name }} · {{ item.enrollment.classroom.grade_label }} · {{ item.enrollment.classroom.classroom_label }} · {{ item.enrollment.period_key }}
        </p>
        <p class="break-all text-sm text-muted">
          Referencia de matrícula: {{ item.enrollment_id }}
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton @click="select(item, 'certified')">
            Certificar
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            @click="select(item, 'returned')"
          >
            Devolver
          </UButton>
        </div>
      </li>
    </ul>
    <p
      v-if="data.hasMore"
      class="mt-3 text-sm text-muted"
    >
      Las demás notas aparecerán al resolver estas solicitudes.
    </p>

    <UModal
      v-model:open="open"
      :title="decision === 'returned' ? 'Devolver nota' : 'Confirmar certificación'"
      :description="selected?.enrollment.student_name ? 'Contrasta el nombre y la nota con el registro del aula.' : 'No hay nombre registrado; verifica la referencia antes de decidir.'"
    >
      <template #body>
        <div class="space-y-3">
          <div
            v-if="selected"
            class="space-y-1"
          >
            <p class="font-semibold">
              {{ selected.enrollment.student_name ?? 'Nombre no registrado' }}
            </p>
            <p class="text-sm text-muted">
              {{ selected.enrollment.classroom.school_name }} · {{ selected.enrollment.classroom.grade_label }} · {{ selected.enrollment.classroom.classroom_label }}
            </p>
            <p>{{ selected.exam?.subject_label }} · {{ selected.exam?.exam_label }}: {{ number.format(selected.score) }} / {{ number.format(selected.max_score) }}</p>
            <p class="break-all text-xs text-muted">
              Referencia: {{ selected.enrollment_id }}
            </p>
          </div>
          <UFormField
            v-if="decision === 'returned'"
            label="Motivo de devolución"
            name="return-reason"
            required
          >
            <UTextarea
              v-model="reason"
              :maxlength="240"
              class="w-full"
            />
          </UFormField>
          <UAlert
            v-if="failure && open"
            color="error"
            :title="failure"
            role="alert"
          />
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="open = false"
        >
          Cancelar
        </UButton>
        <UButton
          :loading="busy"
          :disabled="decision === 'returned' && !reason.trim()"
          @click="decide"
        >
          {{ decision === 'returned' ? 'Confirmar devolución' : 'Confirmar certificación' }}
        </UButton>
      </template>
    </UModal>
  </UCard>
</template>
