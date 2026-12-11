<script setup lang="ts">
import { studentAliasSchema } from '~~/shared/types/student-alias'

const { data, status, error, refresh } = useFetch('/api/account/alias', { server: false })
const alias = ref('')
const saving = ref(false)
const message = ref<string>()
const toast = useToast()
watch(() => data.value?.alias, (value) => {
  alias.value = value ?? ''
}, { immediate: true })
async function save() {
  if (saving.value || error.value || status.value === 'pending') return
  const parsed = studentAliasSchema.safeParse({ alias: alias.value })
  if (!parsed.success) {
    message.value = 'Usa de 3 a 40 caracteres: letras, números, espacios, puntos, guiones o guiones bajos. Empieza con una letra o un número.'
    return
  }
  saving.value = true
  message.value = undefined
  try {
    const saved = await $fetch('/api/account/alias', { method: 'PATCH', body: parsed.data })
    data.value = saved
    alias.value = saved.alias
    toast.add({ title: 'Alias actualizado en todos tus rankings.', color: 'success' })
  } catch (cause) {
    message.value = (cause as { statusCode?: number }).statusCode === 409 ? 'Ese alias ya está en uso. Elige otro.' : 'No se pudo guardar el alias. Tu texto se conserva; puedes reintentar.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UCard>
    <template #header>
      <h2 class="font-semibold">
        Tu alias en el ranking
      </h2>
    </template>
    <p class="mb-4 text-sm text-muted">
      Así te reconocerás en todos tus rankings. El alias es público cuando decides competir; tu nombre y tu correo no se muestran.
    </p>
    <UAlert
      v-if="error"
      color="error"
      title="No se pudo cargar tu alias"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          @click="refresh()"
        >
          Reintentar
        </UButton>
      </template>
    </UAlert>
    <form
      v-else
      class="space-y-4"
      novalidate
      @submit.prevent="save"
    >
      <p
        v-if="data?.alias"
        class="text-sm"
      >
        Alias actual: <strong>{{ data.alias }}</strong>
      </p>
      <UFormField
        label="Alias del alumno"
        :error="message"
        description="Evita usar tu nombre completo u otros datos personales."
      >
        <UInput
          v-model="alias"
          :disabled="saving || status === 'pending'"
          maxlength="40"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        :loading="saving"
        :disabled="saving || status === 'pending' || alias.trim() === data?.alias"
      >
        Guardar alias
      </UButton>
    </form>
    <p class="mt-4 text-sm text-muted">
      Cambiar el alias no activa tu participación. Puedes elegir si compites desde Ranking.
    </p>
  </UCard>
</template>
