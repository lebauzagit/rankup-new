import type { TerritorialAction, TerritorialCatalog } from '../repositories/territory'
import { saveTerritorialEntry } from '../repositories/territory'

export function useTerritorialActions({ refresh, error }: TerritorialCatalog) {
  const busy = ref(false)
  const toast = useToast()

  const successTitles = {
    link: 'Aula vinculada. No se modificó ningún ranking.',
    school: 'Escuela registrada.',
    edit_school: 'Escuela actualizada.',
    delete_school: 'Escuela eliminada.'
  }
  const conflictTitles = {
    link: 'El aula ya tiene una escuela vinculada.',
    school: 'El código ya existe en ese municipio.',
    edit_school: 'El código ya existe en ese municipio.',
    delete_school: 'La escuela tiene registros vinculados y no se puede eliminar.'
  }

  async function submit(body: TerritorialAction, onSuccess: (id: string) => void) {
    if (busy.value) return
    busy.value = true
    try {
      const { id } = await saveTerritorialEntry(body)
      onSuccess(id)
      toast.add({ title: successTitles[body.action], color: 'success' })
      await refresh()
      if (error.value) toast.add({ title: 'El cambio se guardó, pero la lista no se actualizó. Recarga la página.', color: 'warning' })
    } catch (cause) {
      const status = (cause as { statusCode?: number }).statusCode
      if (status === 409) toast.add({ title: conflictTitles[body.action], color: 'error' })
      else if (status === 422 && body.action === 'link') toast.add({ title: 'No se pudo verificar la escuela. Recarga la página y revisa otra vez el código y el municipio.', color: 'error' })
      else if (status === 404) toast.add({ title: 'No encontré el registro seleccionado. Recarga la página.', color: 'error' })
      else if (status === 403) toast.add({ title: 'Tu cuenta no tiene permiso para administrar el catálogo.', color: 'error' })
      else toast.add({ title: 'No pude completar el cambio. Inténtalo de nuevo.', color: 'error' })
    } finally {
      busy.value = false
    }
  }

  return { busy, submit }
}
