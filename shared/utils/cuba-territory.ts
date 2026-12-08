export interface TerritorialMunicipality {
  id: string
  name: string
  region_name: string
  region_code: string
  country_code: string
  municipality_code: string
}

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'es')

export function isCubanMunicipality(item: TerritorialMunicipality) {
  return item.country_code === 'CU' && /^(?:2[1-9]|3[0-5]|40)$/.test(item.region_code)
    && /^\d{4}$/.test(item.municipality_code) && item.municipality_code.startsWith(item.region_code)
}

export function cubanProvinceOptions(municipalities: readonly TerritorialMunicipality[]) {
  const provinces = new Map<string, string>()
  for (const item of municipalities) {
    if (isCubanMunicipality(item)) {
      provinces.set(item.region_code, item.region_code === '40' ? 'Isla de la Juventud (municipio especial)' : item.region_name)
    }
  }
  return [...provinces].map(([value, label]) => ({ value, label })).sort(byLabel)
}

export function cubanMunicipalitiesForProvince<T extends TerritorialMunicipality>(municipalities: readonly T[], selected?: string) {
  return selected ? municipalities.filter(item => item.region_code === selected && isCubanMunicipality(item)) : []
}

export function cubanMunicipalityOptions(municipalities: readonly TerritorialMunicipality[], selected?: string) {
  return cubanMunicipalitiesForProvince(municipalities, selected).map(item => ({
    value: item.id,
    label: item.name
  })).sort(byLabel)
}

export function suggestedCubanProvince(municipalities: readonly TerritorialMunicipality[], schoolMunicipalityIds: readonly string[]) {
  const linkedIds = new Set(schoolMunicipalityIds)
  const provinces = new Set(municipalities
    .filter(item => linkedIds.has(item.id) && isCubanMunicipality(item))
    .map(item => item.region_code))
  return provinces.size === 1 ? [...provinces][0] : undefined
}
