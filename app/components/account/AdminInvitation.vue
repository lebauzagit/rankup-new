<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

const schema = z.object({ email: z.string().trim().pipe(z.email('Introduce un correo válido').max(254)) })
const state = reactive({ email: '' })
const busy = ref(false)
const result = shallowRef<{ email: string, url: string }>()
const toast = useToast()

watch(() => state.email, () => {
  result.value = undefined
})

async function submit(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (busy.value) return
  result.value = undefined
  busy.value = true
  try {
    result.value = await $fetch('/api/account/invitations', { method: 'POST', body: event.data })
    toast.add({ title: 'Enlace generado. Todavía no se ha enviado.', color: 'success' })
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    const title = status === 409
      ? 'Ese correo ya tiene una cuenta activa.'
      : status === 503
        ? 'No se pudo generar el enlace. Revisa la configuración de invitaciones.'
        : 'No se pudo generar el enlace. Inténtalo más tarde.'
    toast.add({ title, color: 'error' })
  } finally {
    busy.value = false
  }
}

async function copyLink() {
  if (!result.value) return
  try {
    await navigator.clipboard.writeText(result.value.url)
    toast.add({ title: 'Enlace copiado.', color: 'success' })
  } catch {
    toast.add({ title: 'No se pudo copiar. Selecciona el enlace y cópialo manualmente.', color: 'error' })
  }
}
</script>

<template>
  <UCard class="mt-6">
    <template #header>
      <h2 class="text-xl font-semibold">
        Invitar a RankUp
      </h2>
    </template>

    <UForm
      :schema="schema"
      :state="state"
      class="space-y-3"
      @submit="submit"
    >
      <UFormField
        label="Correo de la persona invitada"
        name="email"
        help="Genera un enlace de un solo uso. RankUp no envía el correo ni asigna roles."
        required
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="off"
          :disabled="busy"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        icon="i-lucide-user-plus"
        :loading="busy"
      >
        Generar invitación
      </UButton>
    </UForm>

    <div
      v-if="result"
      class="mt-4 space-y-2"
    >
      <p class="break-all text-sm text-muted">
        Envía el enlace solo a {{ result.email }}. Quien lo tenga puede activar la cuenta.
      </p>
      <p
        v-if="result.url.startsWith('http://localhost:')"
        class="text-sm text-muted"
      >
        Este enlace solo funciona en este equipo porque apunta a localhost.
      </p>
      <UInput
        :model-value="result.url"
        aria-label="Enlace privado de invitación"
        readonly
        class="w-full"
      />
      <UButton
        variant="soft"
        icon="i-lucide-copy"
        @click="copyLink"
      >
        Copiar enlace
      </UButton>
    </div>
  </UCard>
</template>
