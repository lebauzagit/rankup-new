import type { RankUpAccount } from '../../../../shared/types/account'
import type { TableViewContext } from '../../../../shared/utils/table-tools'
import { isClassroomsPath } from '../utils/classroom-navigation'

export function useClassroomNavigation() {
  const account = useState<RankUpAccount | null>('rankup-account', () => null)
  const snapshot = useState<string[]>('rankup-classroom-order', () => [])
  const tableContext = useState<TableViewContext>('rankup-classroom-table', () => ({ filters: {}, page: 1 }))
  const activeTab = useState('rankup-classroom-detail-tab', () => 'resumen')

  function clear() {
    snapshot.value = []
    tableContext.value = { filters: {}, page: 1 }
    activeTab.value = 'resumen'
  }

  watch(() => account.value?.email, (email, previous) => {
    if (previous && email !== previous) clear()
  })
  onBeforeRouteLeave((to) => {
    if (!isClassroomsPath(to.path)) clear()
  })

  return { snapshot, tableContext, activeTab }
}
