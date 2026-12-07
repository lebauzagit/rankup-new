import type { RankUpAccount } from '../../../../shared/types/account'
import type { TableViewContext } from '../../../../shared/utils/table-tools'
import type { ClassroomAdmissionsTab } from '../utils/classroom-list'
import { isClassroomsPath } from '../utils/classroom-navigation'

export function useClassroomNavigation() {
  const account = useState<RankUpAccount | null>('rankup-account', () => null)
  const snapshot = useState<string[]>('rankup-classroom-order', () => [])
  const listTab = useState<ClassroomAdmissionsTab>('rankup-classroom-list-tab', () => 'open')
  const listContexts = useState<Record<ClassroomAdmissionsTab, TableViewContext>>('rankup-classroom-list-contexts', () => ({
    open: { filters: {}, page: 1 },
    closed: { filters: {}, page: 1 }
  }))
  const tableContext = computed({
    get: () => listContexts.value[listTab.value],
    set: (context: TableViewContext) => { listContexts.value[listTab.value] = context }
  })
  const activeTab = useState('rankup-classroom-detail-tab', () => 'resumen')

  function clear() {
    snapshot.value = []
    listTab.value = 'open'
    listContexts.value = { open: { filters: {}, page: 1 }, closed: { filters: {}, page: 1 } }
    activeTab.value = 'resumen'
  }

  watch(() => account.value?.email, (email, previous) => {
    if (previous && email !== previous) clear()
  })
  onBeforeRouteLeave((to) => {
    if (!isClassroomsPath(to.path)) clear()
  })

  return { snapshot, tableContext, activeTab, listTab }
}
