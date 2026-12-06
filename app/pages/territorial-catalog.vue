<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Escuelas y municipios' })

const { data, error, pending, refresh } = await useFetch('/api/catalog/territory')
const municipality = reactive({ country: 'CU', regionCode: '', region: '', municipalityCode: '', name: '', source: '' })
const school = reactive({ municipalityId: '', schoolCode: '', name: '', source: '' })
const classroomId = ref('')
const schoolId = ref('')
const confirmed = ref(false)
const busy = ref(false)
const failure = ref('')
const notice = ref('')
const selected = computed(() => data.value?.classrooms.find(c => c.id === classroomId.value))
const linked = computed(() => data.value?.classrooms.filter(c => c.school_id) ?? [])
const matchingSchools = computed(() => {
  const name = selected.value?.school_name.trim().toLowerCase()
  return name ? (data.value?.schools ?? []).filter(s => s.name.trim().toLowerCase() === name) : []
})
watch(classroomId, () => {
  schoolId.value = ''
})
watch([classroomId, schoolId], () => {
  confirmed.value = false
})

type School = { id: string, name: string, municipality_id: string, school_code: string }
type Municipality = { name: string, region_name: string, country_code: string, municipality_code: string }
type Action
  = | ({ action: 'municipality' } & typeof municipality)
    | ({ action: 'school' } & typeof school)
    | { action: 'link', classroomId: string, schoolId: string, confirmed: true }

function describeMunicipality(m: Municipality) {
  return m.name + ' · ' + m.region_name + ' · ' + m.country_code + ' · ' + m.municipality_code
}
function describeSchool(s?: School) {
  if (!s) return 'Escuela registrada'
  const location = data.value?.municipalities.find(m => m.id === s.municipality_id)
  return s.name + ' · ' + s.school_code + (location ? ' · ' + describeMunicipality(location) : '')
}
async function submit(body: Action) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  notice.value = ''
  try {
    const result = await $fetch('/api/catalog/territory', { method: 'POST', body })
    if (body.action === 'municipality') {
      school.municipalityId = result.id
      municipality.municipalityCode = ''
      municipality.name = ''
    } else if (body.action === 'school') {
      school.schoolCode = ''
      school.name = ''
    } else {
      classroomId.value = ''
      confirmed.value = false
    }
    notice.value = body.action === 'link' ? 'Aula vinculada. No se modificó ningún ranking.' : 'Registro guardado.'
    await refresh()
    if (error.value) failure.value = 'El cambio se guardó, pero la lista no se actualizó. Recarga la página.'
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status === 409) failure.value = 'El código ya existe en ese ámbito o el aula ya tiene otra escuela vinculada.'
    else if (status === 422 && body.action === 'link') failure.value = 'El nombre de la escuela no coincide con el registrado en el aula.'
    else if (status === 404) failure.value = 'No encontré el registro seleccionado. Recarga la página.'
    else if (status === 403) failure.value = 'Tu cuenta no tiene permiso para administrar el catálogo.'
    else failure.value = 'No pude guardar el cambio. Revisa los campos e inténtalo de nuevo.'
  } finally {
    busy.value = false
  }
}
function link() {
  if (!classroomId.value || !matchingSchools.value.some(s => s.id === schoolId.value) || !confirmed.value) return
  return submit({ action: 'link', classroomId: classroomId.value, schoolId: schoolId.value, confirmed: true })
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header>
      <h1 class="text-2xl font-semibold">
        Escuelas y municipios
      </h1>
      <p class="mt-2 text-muted">
        Registra códigos de una fuente institucional y vincula cada aula a la escuela correcta.
        Esta pantalla no publica ningún ranking.
      </p>
    </header>
    <UAlert
      v-if="pending && !data"
      title="Cargando el catálogo…"
    />
    <UAlert
      v-else-if="error?.statusCode === 403"
      color="warning"
      title="Solo para administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No pude cargar el catálogo."
    />
    <template v-if="data">
      <UAlert
        v-if="notice"
        color="success"
        :title="notice"
      />
      <UAlert
        v-if="failure"
        color="error"
        :title="failure"
      />
      <div class="grid gap-4 md:grid-cols-2">
        <UCard>
          <template #header>
            <h2 class="font-semibold">
              Registrar municipio
            </h2>
          </template>
          <form
            class="space-y-3"
            @submit.prevent="submit({ action: 'municipality', ...municipality })"
          >
            <UFormField label="Código del país">
              <UInput
                v-model="municipality.country"
                maxlength="2"
                required
              />
            </UFormField>
            <UFormField label="Provincia o región">
              <UInput
                v-model="municipality.region"
                maxlength="100"
                required
              />
            </UFormField>
            <UFormField label="Código de provincia o región">
              <UInput
                v-model="municipality.regionCode"
                maxlength="30"
                required
              />
            </UFormField>
            <UFormField label="Municipio">
              <UInput
                v-model="municipality.name"
                maxlength="120"
                required
              />
            </UFormField>
            <UFormField label="Código del municipio">
              <UInput
                v-model="municipality.municipalityCode"
                maxlength="30"
                required
              />
            </UFormField>
            <UFormField label="Fuente institucional (enlace o referencia)">
              <UInput
                v-model="municipality.source"
                maxlength="350"
                required
              />
            </UFormField>
            <UButton
              type="submit"
              label="Guardar municipio"
              :disabled="busy"
            />
          </form>
        </UCard>
        <UCard>
          <template #header>
            <h2 class="font-semibold">
              Registrar escuela
            </h2>
          </template>
          <form
            class="space-y-3"
            @submit.prevent="submit({ action: 'school', ...school })"
          >
            <label class="block text-sm">
              Municipio
              <select
                v-model="school.municipalityId"
                required
                class="mt-1 block w-full rounded-md border border-default bg-default p-2"
              >
                <option
                  disabled
                  value=""
                >Selecciona un municipio</option>
                <option
                  v-for="m in data.municipalities"
                  :key="m.id"
                  :value="m.id"
                >{{ describeMunicipality(m) }}</option>
              </select>
            </label>
            <UFormField label="Nombre de la escuela">
              <UInput
                v-model="school.name"
                maxlength="160"
                required
              />
            </UFormField>
            <UFormField label="Código institucional">
              <UInput
                v-model="school.schoolCode"
                maxlength="40"
                required
              />
            </UFormField>
            <UFormField label="Fuente institucional (enlace o referencia)">
              <UInput
                v-model="school.source"
                maxlength="350"
                required
              />
            </UFormField>
            <UButton
              type="submit"
              label="Guardar escuela"
              :disabled="busy || !school.municipalityId"
            />
          </form>
        </UCard>
      </div>
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Vincular aula
          </h2>
        </template>
        <form
          class="space-y-3"
          @submit.prevent="link"
        >
          <label class="block text-sm">
            Aula sin vincular
            <select
              v-model="classroomId"
              required
              class="mt-1 block w-full rounded-md border border-default bg-default p-2"
            >
              <option
                disabled
                value=""
              >Selecciona un aula</option>
              <option
                v-for="c in data.classrooms.filter(room => !room.school_id)"
                :key="c.id"
                :value="c.id"
              >
                {{ c.school_name }} · {{ c.grade_label }} · {{ c.classroom_label }} · {{ c.period_key }}
              </option>
            </select>
          </label>
          <UAlert
            v-if="selected && !matchingSchools.length"
            color="warning"
            title="Registra primero la escuela con el nombre que aparece en el aula."
          />
          <label
            v-if="matchingSchools.length"
            class="block text-sm"
          >
            Escuela y municipio
            <select
              v-model="schoolId"
              required
              class="mt-1 block w-full rounded-md border border-default bg-default p-2"
            >
              <option
                disabled
                value=""
              >Selecciona la escuela correcta</option>
              <option
                v-for="s in matchingSchools"
                :key="s.id"
                :value="s.id"
              >{{ describeSchool(s) }}</option>
            </select>
          </label>
          <UCheckbox
            v-if="schoolId"
            v-model="confirmed"
            label="Verifiqué el código y el municipio; quiero vincular esta aula."
          />
          <UButton
            type="submit"
            label="Vincular aula"
            :disabled="busy || !schoolId || !confirmed"
          />
        </form>
        <ul
          v-if="linked.length"
          class="mt-4 list-disc space-y-1 pl-5 text-sm text-muted"
        >
          <li
            v-for="c in linked"
            :key="c.id"
          >
            {{ c.grade_label }} · {{ c.classroom_label }} · {{ c.period_key }}: {{ describeSchool(data.schools.find(s => s.id === c.school_id)) }}
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
