import type { HookContext } from '../declarations'
import { Knex } from 'knex'
import { RelationConfig } from './many-to-many'
import { ensureArray } from '../utils/ensureArray'
import { Type } from '@feathersjs/typebox'
import { userSchema } from '../services/users/users.schema'

export const includeSchema = Type.Recursive(Self =>
  Type.Object({
    relation: Type.String(),
    fields: Type.Optional(Type.Array(Type.String())),
    nested: Type.Optional(Self)
  })
)

export const populateManyToManyRelations = (relations: RelationConfig[]) => {
  return async (context: HookContext) => {
    const { method, result, params, app } = context
    if (!['find', 'get'].includes(method)) return context
    if (!params.query?.$include) return context

    const knex = app.get('postgresqlClient') as Knex
    const includes = ensureArray(params.query.$include)
    const records = Array.isArray(result.data) ? result.data : [result]

    for (const include of includes) {
      const rel = relations.find(r => r.as === include.relation)
      if (!rel) continue

      for (const record of records) {
        let query = knex(rel.joinTable)
          .join(rel.targetTable!, `${rel.joinTable}.${rel.targetKey}`, `${rel.targetTable}.id`)
          .where(`${rel.joinTable}.${rel.sourceKey}`, record.id)

        if (include.fields?.length) {
          query = query.select(include.fields.map((f: any) => `${rel.targetTable}.${f}`))
        } else {
          query = query.select(`${rel.targetTable}.*`)
        }

        const rows = await query
        record[rel.as] = rows

        // Handle nested includes recursively
        if (include.nested?.length) {
          context.params = { ...params, query: { $include: include.nested } }
          record[rel.as] = await Promise.all(
            record[rel.as].map(async (child: any) => {
              const childContext = { ...context, result: child }
              await populateManyToManyRelations(relations)(childContext as any)
              return childContext.result
            })
          )
        }
      }
    }

    return context
  }
}
