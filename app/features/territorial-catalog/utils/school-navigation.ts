export const territorialCatalogPath = '/territorial-catalog'

export function schoolPath(id: string) {
  return territorialCatalogPath + '/escuelas/' + encodeURIComponent(id)
}
