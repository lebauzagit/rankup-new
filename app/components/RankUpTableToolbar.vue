<script setup lang="ts">
defineProps<{
  searchLabel: string
  selectedCount: number
  visibleCount: number
}>()

const query = defineModel<string>({ required: true })
const emit = defineEmits<{ exportCsv: [], clearSelection: [] }>()
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <UInput
        v-model="query"
        icon="i-lucide-search"
        :aria-label="searchLabel"
        :placeholder="searchLabel"
        class="min-w-0"
      >
        <template
          v-if="query"
          #trailing
        >
          <UButton
            color="neutral"
            icon="i-lucide-x"
            variant="ghost"
            size="xs"
            aria-label="Limpiar búsqueda"
            @click="query = ''"
          />
        </template>
      </UInput>
      <slot name="filters" />
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <p
        aria-live="polite"
        class="text-sm text-muted"
      >
        {{ selectedCount ? selectedCount + ' de ' + visibleCount + ' seleccionadas' : visibleCount + ' filas' }}
      </p>
      <UButton
        v-if="selectedCount"
        color="neutral"
        variant="ghost"
        label="Quitar selección"
        @click="emit('clearSelection')"
      />
      <UButton
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :label="selectedCount ? 'Exportar selección (CSV)' : 'Exportar visibles (CSV)'"
        :disabled="!visibleCount"
        @click="emit('exportCsv')"
      />
    </div>
  </div>
</template>
