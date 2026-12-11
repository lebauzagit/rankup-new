import type { NavigationMenuItem } from '@nuxt/ui'

export const navLinks: NavigationMenuItem[] = [{
  label: 'Inicio',
  icon: 'i-lucide-house',
  to: '/',
  exact: true
}, {
  label: 'Guía de uso',
  icon: 'i-lucide-book-open',
  to: '/docs/getting-started'
}, {
  label: 'Acerca de',
  icon: 'i-lucide-info',
  to: '/about',
  exact: true
}]
