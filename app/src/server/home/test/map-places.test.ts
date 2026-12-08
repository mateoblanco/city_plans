import { describe, expect, it } from 'vitest'
import { homeMapOrigin } from '../map-places'

describe('homeMapOrigin (desde dónde busca el mapa de la home)', () => {
  it('con la ubicación en Montevideo: esa', () => {
    expect(homeMapOrigin('-34.906,-56.191')).toBe('-34.906,-56.191')
  })

  it('sin ubicación, negada o salteada: el centro', () => {
    for (const cookie of [null, undefined, '', 'denied', 'skip', 'basura']) expect(homeMapOrigin(cookie)).toBe('-34.901,-56.164')
  })

  it('fuera de Montevideo (Buenos Aires): el centro', () => {
    expect(homeMapOrigin('-34.603,-58.381')).toBe('-34.901,-56.164')
  })
})
