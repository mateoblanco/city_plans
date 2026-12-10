import { and } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import { filtersOf, orderOf, queryWords } from './list.ts'

const dialect = new PgDialect()
const render = (sql: ReturnType<typeof and>) => dialect.sqlToQuery(sql!)

describe('búsqueda por nombre en el listado', () => {
  it('parte lo escrito en palabras, sin repetir ni espacios de más', () => {
    expect(queryWords('  Facal  18 de   julio ')).toEqual(['facal', '18', 'de', 'julio'])
    expect(queryWords('bar Bar')).toEqual(['bar'])
    expect(queryWords('   ')).toEqual([])
    expect(queryWords(undefined)).toEqual([])
  })

  it('un like por palabra, todos juntos (AND), sobre f_unaccent(lower(name)) para usar el índice trigram', () => {
    const query = render(and(...filtersOf({ sort: 'name', q: 'la pasiva pocitos' })))
    expect(query.sql.match(/like/g)).toHaveLength(3)
    expect(query.sql).toContain(' and ')
    expect(query.sql).not.toContain(' or ')
    expect(query.sql).toContain('f_unaccent(lower("places"."name"))')
    expect(query.params).toEqual(['la', 'pasiva', 'pocitos'])
  })

  it('% y _ siguen siendo literales en cada palabra', () => {
    expect(render(and(...filtersOf({ sort: 'name', q: '100% café_bar' }))).params).toEqual(['100\\%', 'café\\_bar'])
  })

  it('sin búsqueda, ningún filtro de nombre', () => {
    expect(filtersOf({ sort: 'name' })).toHaveLength(0)
    expect(filtersOf({ sort: 'name', q: '  ' })).toHaveLength(0)
  })

  it('por popularidad con búsqueda: primero los que empiezan con lo escrito', () => {
    const [first, ...rest] = orderOf('prominence', 'bar ')
    const query = dialect.sqlToQuery(first)
    expect(query.sql).toMatch(/case when f_unaccent\(lower\("places"\."name"\)\) like f_unaccent\(lower\(\$1\)\) \|\| '%' then 0 else 1 end/)
    expect(query.params).toEqual(['bar'])
    expect(rest).toHaveLength(2)
    expect(orderOf('prominence')).toHaveLength(2)
    expect(orderOf('name', 'bar')).toHaveLength(2)
  })
})
