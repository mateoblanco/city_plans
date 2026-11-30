import { describe, expect, it } from 'vitest'
import { cardProviders, choiceKey, matchesChoice, parseChoice, selectedProviders, type PlaceDiscount } from '../selection'

describe('parseChoice', () => {
  it('lee el proveedor del catálogo (los ids con guion también)', () => {
    expect(parseChoice('itau')).toEqual({ provider: 'itau' })
    expect(parseChoice('itau-personal-bank')).toEqual({ provider: 'itau-personal-bank' })
    expect(choiceKey({ provider: 'bbva' })).toBe('bbva')
  })

  it('un link viejo con el tipo de tarjeta vale por su banco', () => {
    expect(parseChoice('itau.credit')).toEqual({ provider: 'itau' })
    expect(parseChoice('itau-personal-bank.debit')).toEqual({ provider: 'itau-personal-bank' })
  })

  it('descarta proveedores que no existen y sufijos desconocidos', () => {
    for (const raw of ['nubank', 'nubank.credit', 'bbva.other', '.credit', 'bbva.', 'bbva.credit.x', '']) expect(parseChoice(raw)).toBeNull()
  })
})

describe('matchesChoice', () => {
  it('mismo proveedor, con cualquier tipo de tarjeta', () => {
    expect(matchesChoice({ provider: 'itau', cardType: 'credit' }, { provider: 'itau' })).toBe(true)
    expect(matchesChoice({ provider: 'brou', cardType: 'debit' }, { provider: 'brou' })).toBe(true)
    expect(matchesChoice({ provider: 'santander', cardType: 'other' }, { provider: 'santander' })).toBe(true)
    expect(matchesChoice({ provider: 'itau', cardType: 'credit' }, { provider: 'bbva' })).toBe(false)
  })
})

describe('cardProviders', () => {
  const discounts: PlaceDiscount[] = [
    { provider: 'santander', cardType: 'credit' },
    { provider: 'bbva', cardType: 'debit' },
    { provider: 'itau', cardType: 'credit' },
    { provider: 'bbva', cardType: 'credit' },
  ]

  it('sin filtro: todos los proveedores del lugar, sin repetir y en el orden de la config', () => {
    expect(cardProviders(discounts, [])).toEqual([{ id: 'itau', name: 'Itaú' }, { id: 'santander', name: 'Santander' }, { id: 'bbva', name: 'BBVA' }])
    expect(cardProviders([], [])).toEqual([])
  })

  it('con filtro: sólo los bancos elegidos', () => {
    expect(cardProviders(discounts, [{ provider: 'bbva' }])).toEqual([{ id: 'bbva', name: 'BBVA' }])
    expect(cardProviders(discounts, [{ provider: 'brou' }])).toEqual([])
    expect(cardProviders(discounts, [{ provider: 'santander' }, { provider: 'itau' }])).toEqual([{ id: 'itau', name: 'Itaú' }, { id: 'santander', name: 'Santander' }])
  })
})

describe('selectedProviders', () => {
  it('sin repetir y en el orden de la config', () => {
    expect(selectedProviders([{ provider: 'bbva' }, { provider: 'itau' }, { provider: 'bbva' }])).toEqual(['itau', 'bbva'])
  })
})
