export async function readGradePages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null, error: unknown }>
): Promise<T[] | null> {
  const rows: T[] = []
  const size = 100
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error || !data) return null
    rows.push(...data)
    if (data.length < size) return rows
  }
}
