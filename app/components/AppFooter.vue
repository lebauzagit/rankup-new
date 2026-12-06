<template>
  <UFooter class="border-t border-default">
    <template #left>
      <p class="text-sm text-muted">
        RankUp · Seguimiento académico
      </p>
    </template>

    <template #right>
      <UNavigationMenu
        :items="navLinks"
        variant="link"
        aria-label="Navegación del pie de página"
      />
    </template>
  </UFooter>
</template>
