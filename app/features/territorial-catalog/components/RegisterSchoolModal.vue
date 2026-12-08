<script setup lang="ts">
import type { SchoolRegistration, TerritorialCatalog } from '../repositories/territory'
import { cubanMunicipalityOptions, cubanProvinceOptions } from '~~/shared/utils/cuba-territory'

type Municipality = NonNullable<TerritorialCatalog['data']['value']>['municipalities'][number]
const props = defineProps<{ municipalities: Municipality[], busy: boolean }>()
const emit = defineEmits<{ save: [body: SchoolRegistration] }>()
const open = defineModel<boolean>('open', { required: true })
const school = reactive<SchoolRegistration>({ municipalityId: '', schoolCode: '', name: '', source: '' })
const provinceCode = ref<string>()
const provinces = computed(() => cubanProvinceOptions(props.municipalities))
const municipalities = computed(() => cubanMunicipalityOptions(props.municipalities, provinceCode.value))
const codeIsValid = computed(() => /^[a-z0-9][a-z0-9._-]{0,39}$/i.test(school.schoolCode.trim()))
const codeError = computed(() => school.schoolCode.trim() && !codeIsValid.value
  ? 'El código debe empezar con una letra o un número y no puede contener espacios.'
  : undefined)
const valid = computed(() => municipalities.value.some(item => item.value === school.municipalityId)
  && codeIsValid.value && school.name.trim() && school.source.trim().length >= 3)
watch(provinceCode, () => {
  school.municipalityId = ''
}, { flush: 'sync' })
watch(open, (value) => {
  if (value) return
  provinceCode.value = undefined
  Object.assign(school, { municipalityId: '', schoolCode: '', name: '', source: '' })
})

function save() {
  if (valid.value && !props.busy) emit('save', { ...school })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Registrar escuela"
    description="Selecciona la provincia y el municipio oficial e indica los datos de la escuela."
    :dismissible="!busy"
    :close="!busy"
  >
    <UButton
      icon="i-lucide-plus"
      label="Registrar escuela"
      aria-label="Registrar escuela"
      title="Registrar escuela"
      :ui="{ label: 'hidden sm:inline' }"
      size="sm"
    />
    <template #body>
      <form
        id="rankup-register-school"
        class="grid gap-4"
        @submit.prevent="save"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            label="Provincia"
            required
          >
            <USelectMenu
              v-model="provinceCode"
              :items="provinces"
              value-key="value"
              placeholder="Selecciona una provincia"
              :search-input="{ placeholder: 'Buscar provincia…' }"
              :disabled="busy"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Municipio"
            required
          >
            <USelectMenu
              v-model="school.municipalityId"
              :items="municipalities"
              value-key="value"
              :placeholder="provinceCode ? 'Selecciona un municipio' : 'Selecciona una provincia primero'"
              :search-input="{ placeholder: 'Buscar municipio…' }"
              :disabled="busy || !provinceCode"
              class="w-full"
            />
          </UFormField>
        </div>
        <UFormField
          label="Nombre de la escuela"
          required
        >
          <UInput
            v-model="school.name"
            maxlength="160"
            :disabled="busy"
            required
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Código institucional"
          :error="codeError"
          help="Usa letras, números, puntos, guiones o guiones bajos."
          required
        >
          <UInput
            v-model="school.schoolCode"
            maxlength="40"
            :disabled="busy"
            required
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Fuente institucional"
          help="Enlace o referencia que identifica la escuela."
          required
        >
          <UInput
            v-model="school.source"
            minlength="3"
            maxlength="350"
            :disabled="busy"
            required
            class="w-full"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton
          type="button"
          label="Cancelar"
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="rankup-register-school"
          label="Guardar escuela"
          :loading="busy"
          :disabled="busy || !valid"
        />
      </div>
    </template>
  </UModal>
</template>
