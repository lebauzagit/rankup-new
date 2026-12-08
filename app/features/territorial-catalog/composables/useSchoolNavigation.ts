import type { RankUpAccount } from '~~/shared/types/account'
import type { TableViewContext } from '~~/shared/utils/table-tools'
import { territorialCatalogPath } from '../utils/school-navigation'

export function useSchoolNavigation() {
  const account = useState<RankUpAccount | null>('rankup-account', () => null)
  const snapshot = useState<string[]>('rankup-school-order', () => [])
  const schoolContext = useState<TableViewContext>('rankup-school-table-context', () => ({ filters: {}, page: 1 }))
  const lastSchool = useState<string | undefined>('rankup-territory-last-school', () => undefined)
  const detailTab = useState('rankup-school-detail-tab', () => 'resumen')

  function clear() {
    snapshot.value = []
    schoolContext.value = { filters: {}, page: 1 }
    lastSchool.value = undefined
    detailTab.value = 'resumen'
  }

  watch(() => account.value?.email, (email, previous) => {
    if (previous && email !== previous) clear()
  })
  onBeforeRouteLeave((to) => {
    if (to.path !== territorialCatalogPath && !to.path.startsWith(territorialCatalogPath + '/escuelas/')) clear()
  })

  return { snapshot, schoolContext, lastSchool, detailTab }
}
