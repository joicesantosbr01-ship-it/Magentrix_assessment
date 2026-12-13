import { describe, expect, it } from 'vitest'
import { nextPage, putId, takeId, type IdList } from '../idList'

const list = (ids: number[], total = ids.length): IdList => ({ ids, total })

describe('takeId', () => {
  it('removes the id, lowers the total and says where it was', () => {
    const l = list([1, 2, 3], 9)
    expect(takeId(l, 2)).toBe(1)
    expect(l).toEqual({ ids: [1, 3], total: 8 })
  })

  it('leaves a list that does not hold the id alone', () => {
    const l = list([1], 4)
    expect(takeId(l, 7)).toBe(-1)
    expect(takeId(undefined, 7)).toBe(-1)
    expect(l).toEqual({ ids: [1], total: 4 })
  })
})

describe('putId', () => {
  it('adds at the index, at the top when none is given, and counts it', () => {
    const l = list([1, 2], 2)
    putId(l, 3, 1)
    putId(l, 4)
    expect(l).toEqual({ ids: [4, 1, 3, 2], total: 4 })
  })

  it('clamps an index past the end and ignores an id already held', () => {
    const l = list([1], 1)
    putId(l, 2, 99)
    putId(l, 1, 0)
    expect(l).toEqual({ ids: [1, 2], total: 2 })
  })
})

describe('nextPage', () => {
  it('counts tickets held, so a ticket moved out does not make the next page skip one', () => {
    expect(nextPage(0, 50)).toBe(1)
    expect(nextPage(50, 50)).toBe(2)
    // One of the first 50 was moved away: the server's page 2 now starts one ticket later than we hold.
    expect(nextPage(49, 50)).toBe(1)
    expect(nextPage(100, 50)).toBe(3)
  })
})
