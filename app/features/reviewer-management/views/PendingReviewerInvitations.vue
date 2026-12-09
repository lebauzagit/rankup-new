<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'

const props = defineProps<{ schoolId: string }>()
const { data, error, refresh } = useFetch('/api/catalog/reviewer-invitations', {
  query: { school: props.schoolId },
  key: 'rankup-pending-reviewer-invitations:' + props.schoolId,
  server: false
})
const rows = computed(() => data.value?.schoolId === props.schoolId ? data.value.invitations : [])
type Invitation = (typeof rows.value)[number]
const columns: TableColumn<Invitation>[] = [
  { accessorKey: 'email', header: 'Correo' },
  { accessorKey: 'expiresAt', header: 'Vence' },
  { id: 'status', header: 'Estado' },
  { id: 'actions', header: 'Acción' }
]
const formatter = new Intl.DateTimeFormat('es-CU', { dateStyle: 'medium', timeStyle: 'short' })
const target = ref<Invitation>()
const busy = ref(false)
const toast = useToast()
const open = computed({
  get: () => !!target.value,
  set: (next) => { if (!next && !busy.value) target.value = undefined }
})

async function cancel() {
  if (!target.value || busy.value) return
  busy.value = true
  try {
    await $fetch('/api/catalog/reviewer-access', {
      method: 'PATCH',
      body: { schoolId: props.schoolId, accountId: target.value.id, action: 'cancel' }
    })
    target.value = undefined
    toast.add({ title: 'Invitación cancelada', color: 'success' })
    await refresh()
  } catch (cause) {
    const changed = (cause as { statusCode?: number }).statusCode === 409
    toast.add({
      title: changed ? 'La invitación ya cambió de estado.' : 'No se pudo cancelar la invitación.',
      description: changed ? 'Si ya se aceptó, abre la ficha del revisor para retirar su acceso.' : undefined,
      color: 'error'
    })
    if (changed) {
      target.value = undefined
      await refresh()
    }
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  if (data.value) void refresh()
})
</script>

<template>
  <UAlert
    v-if="error"
    color="error"
    title="No se pudieron cargar las invitaciones."
  >
    <template #actions>
      <UButton
        label="Reintentar"
        variant="outline"
        @click="refresh()"
      />
    </template>
  </UAlert>
  <p
    v-else-if="!data"
    role="status"
    class="text-muted"
  >
    Cargando invitaciones…
  </p>
  <template v-else>
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <CustomTable
        :data="rows"
        :columns="columns"
        :row-key="row => row.id"
        title="Invitaciones de la escuela"
        caption="Invitaciones de revisor sin aceptar en la escuela seleccionada"
        empty="No hay invitaciones por aceptar en esta escuela."
        readonly
      >
        <template #expiresAt-cell="{ row }">
          {{ formatter.format(new Date(row.original.expiresAt)) }}
        </template>
        <template #status-cell="{ row }">
          <UBadge
            :color="row.original.expired ? 'neutral' : 'warning'"
            variant="subtle"
          >
            {{ row.original.expired ? 'Vencida' : 'Por aceptar' }}
          </UBadge>
        </template>
        <template #actions-cell="{ row }">
          <UTooltip text="Cancelar invitación">
            <UButton
              icon="i-lucide-mail-x"
              color="error"
              variant="ghost"
              :aria-label="'Cancelar invitación a ' + row.original.email"
              @click="target = row.original"
            />
          </UTooltip>
        </template>
      </CustomTable>
    </UCard>
    <p
      v-if="data.more"
      class="text-sm text-muted"
    >
      Se muestran las 100 invitaciones más recientes.
    </p>
  </template>

  <UModal
    v-model:open="open"
    title="Cancelar invitación"
    :description="target ? 'La invitación a ' + target.email + ' dejará de dar acceso de revisor a esta escuela.' : 'La invitación dejará de dar acceso de revisor a esta escuela.'"
    :dismissible="!busy"
  >
    <template #footer>
      <UButton
        label="Volver"
        color="neutral"
        variant="ghost"
        :disabled="busy"
        @click="target = undefined"
      />
      <UButton
        label="Cancelar invitación"
        color="error"
        :loading="busy"
        @click="cancel"
      />
    </template>
  </UModal>
</template>
