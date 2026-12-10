import { describe, expect, it } from 'vitest'
import { GUIDE_COLORS } from '@/data/guide-colors'
import { pickGuideColor } from './guide-color-pick'

describe('color de una guía nueva', () => {
  it('sin otras guías en el barrio: el primero de la paleta', () => {
    expect(pickGuideColor([])).toBe('#FF8E00')
  })

  it('el primero de una familia que ninguna guía del barrio usa', () => {
    expect(pickGuideColor(['#FF8E00'])).toBe('#FF5C00')
    expect(pickGuideColor(['#D07B00', '#FF5C00'])).toBe('#8A49FF')
  })

  it('todas las familias usadas: el primer color libre; todos usados: el menos usado', () => {
    const oneOfEachFamily = ['#FF8E00', '#FF5C00', '#8A49FF', '#E927F4', '#FF2A8D', '#FF184E', '#FF2334', '#62C803', '#00C251', '#00B475', '#00B39E', '#00B0D3', '#009DEE', '#1E75FF', '#5B56FA', '#FFF5CC', '#FFDA3D', '#FFE4CC', '#CCF0FF', '#CDFAFE', '#CCFFF9', '#00EACF', '#FFCCCD', '#FF9799', '#FCCDFE', '#CCD5FF', '#D9CCFF']
    expect(pickGuideColor(oneOfEachFamily)).toBe('#D07B00')
    const all = [...GUIDE_COLORS, ...GUIDE_COLORS.filter((color) => color !== '#6C12DD')]
    expect(pickGuideColor(all)).toBe('#6C12DD')
  })
})
