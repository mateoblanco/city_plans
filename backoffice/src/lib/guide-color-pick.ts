import { GUIDE_COLOR_FAMILIES, GUIDE_COLORS, type GuideColor } from '@/data/guide-colors'

/**
 * El color de una guía nueva, distinto de las otras guías del mismo barrio (salen juntas en su página): el primero de
 * una familia que ninguna usa; si no hay, el primero que ninguna usa; si están todos, el menos usado.
 */
export function pickGuideColor(usedByNeighborhood: readonly string[]): GuideColor {
  const used = new Map<string, number>()
  for (const color of usedByNeighborhood) used.set(color, (used.get(color) ?? 0) + 1)
  const freeFamily = GUIDE_COLOR_FAMILIES.find((family) => family.colors.every((color) => !used.has(color)))
  if (freeFamily) return freeFamily.colors[0]
  const free = GUIDE_COLORS.find((color) => !used.has(color))
  if (free) return free
  return [...GUIDE_COLORS].sort((a, b) => used.get(a)! - used.get(b)!)[0]
}
