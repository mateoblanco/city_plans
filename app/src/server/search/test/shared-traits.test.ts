import { describe, expect, it } from 'vitest'
import { sharedTraits } from '../shared-traits'

const item = (matchLevel: 'has' | 'maybe', tags: string[], categories = ['cafe'], iconCategory: string | null = null) => ({
  matchLevel,
  row: { tags, categories, iconCategory },
})

describe('sharedTraits', () => {
  it('tags de al menos un tercio de los primeros "has", y el tipo más frecuente', () => {
    const items = [
      item('has', ['work', 'outdoor']),
      item('has', ['work']),
      item('has', ['quiet'], ['bar']),
      // Los "maybe" no cuentan si hay "has".
      item('maybe', ['quiet', 'lively'], ['bar']),
      item('maybe', ['quiet', 'lively'], ['bar']),
    ]
    expect(sharedTraits(items)).toEqual({ tags: ['work', 'outdoor', 'quiet'], kind: 'cafes' })
  })

  it('mira sólo los primeros 12', () => {
    const items = [...Array.from({ length: 12 }, () => item('has', ['work'])), ...Array.from({ length: 20 }, () => item('has', ['wifi']))]
    expect(sharedTraits(items).tags).toEqual(['work'])
  })

  it('sin "has", los primeros; sin resultados, vacío', () => {
    expect(sharedTraits([item('maybe', ['date'], ['bar'])])).toEqual({ tags: ['date'], kind: 'bars' })
    expect(sharedTraits([])).toEqual({ tags: [], kind: null })
  })
})
