import { act, cleanup, render, screen } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SweepMap, type SweepMapPoint } from '@/components/sweep-map'

// Imita a Google con la clave rechazada: actualizar o sacar un marcador tira dentro de la librería.
const markerBehavior = vi.hoisted(() => ({ throwOnUpdate: false, throwOnUnmount: false }))

vi.mock('@vis.gl/react-google-maps', () => ({
  APIProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  Map: ({ children }: { children: ReactNode }) => <div data-testid="sweep-map">{children}</div>,
  AdvancedMarker: function AdvancedMarker({ title, zIndex }: { title: string; zIndex: number }) {
    useEffect(() => {
      if (markerBehavior.throwOnUpdate) throw new TypeError("Cannot read properties of undefined (reading 'get')")
      return () => {
        if (markerBehavior.throwOnUnmount) throw new TypeError("Cannot read properties of undefined (reading 'getRootNode')")
      }
    }, [zIndex])
    return <span>{title}</span>
  },
  AdvancedMarkerAnchorPoint: { CENTER: 'CENTER' },
  useMap: () => null,
}))

const point = (overrides: Partial<SweepMapPoint> = {}): SweepMapPoint => ({
  placeId: 'p1',
  name: 'Bar Uno',
  lat: -34.9,
  lng: -56.17,
  status: 'new',
  selected: false,
  selectable: true,
  dimmed: false,
  ...overrides,
})

function Page({ points }: { points: SweepMapPoint[] }) {
  return (
    <>
      <p>Lista del barrido</p>
      <SweepMap points={points} fitKey="CORDON:done" highlightedId={null} onHover={() => {}} onToggle={() => {}} />
    </>
  )
}

describe('SweepMap', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', 'test-key')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    markerBehavior.throwOnUpdate = false
    markerBehavior.throwOnUnmount = false
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('si un marcador tira al actualizarse, el error queda en el mapa y no se lleva la página', () => {
    const { rerender } = render(<Page points={[point()]} />)
    expect(screen.getByText('Bar Uno')).toBeInTheDocument()

    markerBehavior.throwOnUpdate = true
    rerender(<Page points={[point({ dimmed: true })]} />)

    expect(screen.getByText('Lista del barrido')).toBeInTheDocument()
    expect(screen.getByText(/No se pudo mostrar el mapa/)).toBeInTheDocument()
  })

  it('cuando Google rechaza la clave saca el mapa y dice por qué, aunque sacar los marcadores tire', () => {
    render(<Page points={[point(), point({ placeId: 'p2', name: 'Café Dos' })]} />)

    markerBehavior.throwOnUnmount = true
    act(() => window.gm_authFailure?.())

    expect(screen.getByText('Lista del barrido')).toBeInTheDocument()
    expect(screen.queryByTestId('sweep-map')).not.toBeInTheDocument()
    expect(screen.getByText(/Google Maps rechazó VITE_GOOGLE_MAPS_BROWSER_KEY/)).toBeInTheDocument()
  })
})
