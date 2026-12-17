import { describe, expect, it } from 'vitest'
import { savedFirst, savedIdsIn } from '../saved-first'
import type { MatchLevel } from '../fuse'

type Item = { row: { id: string }; pinned: boolean; matchLevel: MatchLevel; branches: { row: { id: string } }[] }

const item = (id: string, extra: Partial<Item> = {}): Item => ({ row: { id }, pinned: false, matchLevel: 'has', branches: [], ...extra })
const order = (items: Item[], likes: string[]) =>
  savedFirst(items, (entry) => entry.row.id, savedIdsIn(items, likes), (entry) => entry.pinned).map((entry) => entry.row.id)

describe('savedFirst', () => {
  it('sube los guardados "has" en orden estable', () => {
    const items = [item('a'), item('b'), item('c'), item('d')]
    expect(order(items, ['d', 'b'])).toEqual(['b', 'd', 'a', 'c'])
  })

  it('sin likes no cambia nada', () => {
    const items = [item('a'), item('b')]
    expect(order(items, [])).toEqual(['a', 'b'])
  })

  it('un guardado "maybe" queda en su lugar', () => {
    const items = [item('a'), item('b', { matchLevel: 'maybe' }), item('c')]
    expect(order(items, ['b', 'c'])).toEqual(['c', 'a', 'b'])
  })

  it('cuenta una sucursal escondida en la card', () => {
    const items = [item('a'), item('costa-cordon', { branches: [item('costa-pocitos')] })]
    expect(order(items, ['costa-pocitos'])).toEqual(['costa-cordon', 'a'])
  })

  it('el fijado por nombre sigue primero', () => {
    const items = [item('fijado', { pinned: true }), item('a'), item('b')]
    expect(order(items, ['b'])).toEqual(['fijado', 'b', 'a'])
  })

  it('reordena ids sueltos (los placeIds de un grupo)', () => {
    expect(savedFirst(['a', 'b', 'c'], (id) => id, new Set(['c']))).toEqual(['c', 'a', 'b'])
  })
})
