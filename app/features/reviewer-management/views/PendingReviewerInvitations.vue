<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import { adjacentListItems } from '~~/shared/utils/list-navigation'
import type { TableViewContext } from '~~/shared/utils/table-tools'

const props = defineProps<{ schoolId: string, invitationId?: string }>()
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
  { id: 'status', header: 'Estado' }
]
const formatter = new Intl.DateTimeFormat('es-CU', { dateStyle: 'medium', timeStyle: 'short' })
const target = computed(() => rows.value.find(row => row.id === props.invitationId))
const listPath = computed(() => '/reviewers?escuela=' + encodeURIComponent(props.schoolId) + '&tab=invitaciones')
function detailPath(id: string) {
  return '/reviewers/invitations/' + encodeURIComponent(id) + '?escuela=' + encodeURIComponent(props.schoolId)
}
function openInvitation(_: Event, row: TableRow<Invitation>) {
  void navigateTo(detailPath(row.original.id))
}
const contexts = useState<Record<string, TableViewContext>>('rankup-reviewer-invitation-contexts', () => ({}))
const tableContext = computed({
  get: () => contexts.value[props.schoolId] ?? { filters: {}, page: 1 },
  set: (context) => { contexts.value[props.schoolId] = context }
})
const crumbs = computed(() => [
  { label: 'Invitaciones pendientes', to: listPath.value },
  { label: target.value?.email ?? 'Ficha de invitación', active: true }
])
const neighbors = computed(() => {
  const ids = rows.value.map(row => row.id)
  return adjacentListItems(ids, props.invitationId ?? '', new Set(ids))
})
const busy = ref(false)
const toast = useToast()
const open = ref(false)

async function cancel() {
  if (!target.value || busy.value) return
  busy.value = true
  try {
    await $fetch('/api/catalog/reviewer-access', {
      method: 'PATCH',
      body: { schoolId: props.schoolId, accountId: target.value.id, action: 'cancel' }
    })
    open.value = false
    toast.add({ title: 'Invitación cancelada', color: 'success' })
    await refresh()
    await navigateTo(listPath.value)
  } catch (cause) {
    const changed = (cause as { statusCode?: number }).statusCode === 409
    toast.add({
      title: changed ? 'La invitación ya cambió de estado.' : 'No se pudo cancelar la invitación.',
      description: changed ? 'Si ya se aceptó, abre la ficha del supervisor para retirar su acceso.' : undefined,
      color: 'error'
    })
    if (changed) {
      open.value = false
      await refresh()
    }
  } finally {
    busy.value = false
  }
}

async function resend() {
  if (!target.value || busy.value) return
  busy.value = true
  try {
    await $fetch('/api/account/invitations', {
      method: 'POST',
      body: { email: target.value.email, schoolId: props.schoolId, resendId: target.value.id }
    })
    toast.add({ title: 'Invitación reenviada', color: 'success' })
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    toast.add({
      title: status === 409
        ? 'No se puede reenviar en este momento. Revisa el estado de la invitación.'
        : 'No se pudo reenviar la invitación.',
      color: 'error'
    })
  } finally {
    busy.value = false
    await refresh()
  }
}

onMounted(() => {
  if (data.value) void refresh()
})
</script>

<template>
  <CustomBreadcrumb
    v-if="invitationId"
    :items="crumbs"
    :previous-to="neighbors.previous ? detailPath(neighbors.previous) : undefined"
    :next-to="neighbors.next ? detailPath(neighbors.next) : undefined"
    previous-label="Invitación anterior"
    next-label="Invitación siguiente"
    :busy="busy"
  />
  <ClientOnly v-if="invitationId && target && !error">
    <Teleport
      defer
      to="#rankup-dashboard-page-actions"
    >
      <UTooltip text="Reenviar invitación">
        <UButton
          icon="i-lucide-mail-plus"
          color="neutral"
          variant="ghost"
          aria-label="Reenviar invitación"
          :disabled="busy"
          @click="resend"
        />
      </UTooltip>
      <UModal
        v-model:open="open"
        title="Cancelar invitación"
        :description="'La invitación a ' + target.email + ' dejará de dar acceso de supervisor a esta escuela.'"
        :dismissible="!busy"
      >
        <UTooltip text="Cancelar invitación">
          <UButton
            icon="i-lucide-mail-x"
            color="error"
            variant="ghost"
            aria-label="Cancelar invitación"
            @click="open = true"
          />
        </UTooltip>
        <template #footer>
          <UButton
            label="Volver"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="open = false"
          />
          <UButton
            label="Cancelar invitación"
            color="error"
            :loading="busy"
            @click="cancel"
          />
        </template>
      </UModal>
    </Teleport>
  </ClientOnly>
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
  <section
    v-else-if="invitationId"
    class="space-y-4 p-4 sm:p-6"
    aria-labelledby="invitation-heading"
  >
    <h2
      id="invitation-heading"
      class="text-lg font-semibold"
    >
      Ficha de invitación
    </h2>
    <UCard v-if="target">
      <dl class="grid gap-4 sm:grid-cols-3">
        <div class="min-w-0">
          <dt class="text-sm text-muted">
            Correo
          </dt>
          <dd class="break-all font-medium">
            {{ target.email }}
          </dd>
        </div>
        <div>
          <dt class="text-sm text-muted">
            Estado
          </dt>
          <dd>
            <UBadge
              :color="target.expired ? 'neutral' : 'warning'"
              variant="subtle"
            >
              {{ target.expired ? 'Vencida' : 'Por aceptar' }}
            </UBadge>
          </dd>
        </div>
        <div>
          <dt class="text-sm text-muted">
            Vence
          </dt>
          <dd>{{ formatter.format(new Date(target.expiresAt)) }}</dd>
        </div>
      </dl>
    </UCard>
    <UAlert
      v-else
      color="neutral"
      title="Esta invitación ya no está pendiente en la escuela."
    />
  </section>
  <template v-else>
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <CustomTable
        v-model:view-context="tableContext"
        :data="rows"
        :columns="columns"
        :row-key="row => row.id"
        :on-row-select="openInvitation"
        :ui="{ tr: 'data-[selectable=true]:cursor-pointer' }"
        title="Invitaciones de la escuela"
        caption="Invitaciones de supervisor sin aceptar en la escuela seleccionada"
        empty="No hay invitaciones por aceptar en esta escuela."
        readonly
      >
        <template #email-cell="{ row }">
          <NuxtLink
            :to="detailPath(row.original.id)"
            class="font-medium text-primary underline-offset-4 hover:underline"
            @click.stop
          >
            {{ row.original.email }}
          </NuxtLink>
        </template>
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
      </CustomTable>
    </UCard>
    <p
      v-if="data.more"
      class="text-sm text-muted"
    >
      Se muestran las 100 invitaciones más recientes.
    </p>
  </template>
</template>
