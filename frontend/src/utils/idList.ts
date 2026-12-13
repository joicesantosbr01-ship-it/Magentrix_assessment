/**
 * Ticket ids in a list a screen shows (a board column), with the server's count of how
 * many tickets the list has in all. The ticket objects themselves live in the tickets store.
 */
export interface IdList {
  ids: number[]
  total: number
}

/** Removes `id` and returns where it was, or -1 when the list did not hold it. The total goes down with it. */
export function takeId(list: IdList | undefined, id: number): number {
  if (!list) return -1
  const index = list.ids.indexOf(id)
  if (index >= 0) {
    list.ids.splice(index, 1)
    list.total = Math.max(0, list.total - 1)
  }
  return index
}

/** Adds `id` at `index` (the top when left out or negative); a list that already holds it is left alone. */
export function putId(list: IdList | undefined, id: number, index?: number): void {
  if (!list || list.ids.includes(id)) return
  list.ids.splice(index === undefined || index < 0 ? 0 : Math.min(index, list.ids.length), 0, id)
  list.total++
}

/**
 * The server page that holds the first ticket a list has not loaded yet, counted from what the list holds.
 * A ticket moved out since the last page shifts the server's pages by one, so counting pages loaded would
 * skip a ticket; counting tickets held does not.
 */
export function nextPage(loaded: number, pageSize: number): number {
  return Math.floor(loaded / pageSize) + 1
}

/**
 * Adds the ids of a server page that `ids` lacks, each next to its neighbours on that page, so a ticket that turned
 * up near the top is shown there and not at the end.
 */
export function mergePage(ids: readonly number[], page: readonly number[]): number[] {
  const merged = [...ids]
  page.forEach((id, i) => {
    if (merged.includes(id)) return
    const before = page
      .slice(0, i)
      .reverse()
      .find((other) => merged.includes(other))
    const after = page.slice(i + 1).find((other) => merged.includes(other))
    const at = before !== undefined ? merged.indexOf(before) + 1 : after !== undefined ? merged.indexOf(after) : merged.length
    merged.splice(at, 0, id)
  })
  return merged
}
