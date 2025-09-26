// For more information about this file see https://dove.feathersjs.com/guides/cli/hook.html
import { Hook } from '@feathersjs/feathers'
import type { HookContext } from '../declarations'
import { Knex } from 'knex'

export type RelationConfig = {
  // name of the field in incoming data that contains relation input
  // e.g. 'roles' for payload { username: 'a', roles: [1,2] }
  as: string

  // join table name (many-to-many intermediate table)
  joinTable: string

  // column in joinTable that references the current service entity primary key
  // e.g. 'user_id'
  sourceKey: string

  // column in joinTable that references the target table primary key
  // e.g. 'role_id'
  targetKey: string

  // target main table (used when mapping names -> ids)
  // e.g. 'roles'
  targetTable?: string

  // field in targetTable to lookup when incoming items are not IDs (e.g. 'name')
  // default: 'id'
  targetLookupField?: string

  // whether the relation values may be provided as names/strings and need lookup
  // default false (assume provided values are target ids)
  allowLookupByName?: boolean

  // optional transform function applied to each item in relation array to normalize
  // example: (item) => typeof item === 'object' ? item.id : item
  normalizeItem?: (item: any) => any
}

export type ManyToManyOptions = {
  // a single relation or multiple
  relations: RelationConfig | RelationConfig[]

  // how to get knex instance: function or property on app (default 'knex')
  knexGetter?: (context: HookContext) => Knex

  // optional: whether to cleanup join rows on remove (default: true)
  cleanupOnRemove?: boolean

  // optional: if target items are strings and not found, throw? default true
  throwOnMissingTarget?: boolean
}

function ensureArray<T>(v: T | T[] | undefined): T[] {
  if (v === undefined || v === null) return []
  return Array.isArray(v) ? v : [v]
}

export function manyToManyHookFactory(options: ManyToManyOptions) {
  const relations = Array.isArray(options.relations) ? options.relations : [options.relations]

  const before = async (context: HookContext) => {
    const { method, data, id, params } = context
    const knex = context.app.get('postgresqlClient') as Knex
    if (!knex) throw new Error('knex instance not found on app (app.get("knex"))')

    // Only proceed for create / patch / update / remove where relevant
    if (!['create', 'patch', 'update', 'remove'].includes(method)) return context

    // start a transaction and attach to params so after hook uses same trx
    if (!params.__manyToManyTrx) {
      params.__manyToManyTrx = await knex.transaction()
      params.__manyToManyCreatedTrx = true
    }

    // We'll record staged relation changes on params.__manyToMany
    params.__manyToMany = params.__manyToMany || []

    for (const rel of relations) {
      const input = method === 'remove' ? undefined : data && (data as any)[rel.as]

      // If there's no relation data in payload, skip for create/patch/update.
      // For remove, we may want to cleanup join rows (see cleanupOnRemove)
      if (!input && method !== 'remove') continue

      // store original so we can remove from data before it reaches the service
      if (method !== 'remove' && data && (data as any)[rel.as]) {
        // stash normalized values and remove from data to avoid validation/insert conflicts
        const rawItems = ensureArray((data as any)[rel.as])
        // apply optional normalization
        const normalized = rawItems.map(item =>
          rel.normalizeItem
            ? rel.normalizeItem(item)
            : typeof item === 'object' && item !== null
              ? (item.id ?? item)
              : item
        )
        // store for after hook: relation config, items, source id placeholder (for after)
        params.__manyToMany.push({
          rel,
          items: normalized,
          // sourceId is unknown for create — we'll fill it after create
          sourceId: method === 'create' ? null : (id ?? null)
        })
        // remove from outgoing data so main service doesn't try to write relation field
        delete (data as any)[rel.as]
      } else if (method === 'remove') {
        // For remove, we just stage a cleanup job if cleanupOnRemove true
        if (options.cleanupOnRemove ?? true) {
          params.__manyToMany.push({
            rel,
            items: null,
            sourceId: id // the id being removed
          })
        }
      } else if (method === 'patch' || method === 'update') {
        // For patch/update when relation is provided via params.query or params.data.id? We handle only when data contains relation (handled above).
        // But sometimes update may pass id in args, ensure sourceId recorded
        params.__manyToMany.push({
          rel,
          items: ensureArray(input).map(it =>
            rel.normalizeItem
              ? rel.normalizeItem(it)
              : typeof it === 'object' && it !== null
                ? (it.id ?? it)
                : it
          ),
          sourceId: id ?? null
        })
        // remove from data
        if (data) delete (data as any)[rel.as]
      }
    }

    return context
  }

  const after = async (context: HookContext) => {
    const { method, result, id, params } = context
    const knex = context.app.get('postgresqlClient') as Knex
    const trx: Knex.Transaction = params.__manyToManyTrx
    // if there is no staged work, or no trx, nothing to do
    const staged = params.__manyToMany || []
    if (!staged.length) {
      // commit and cleanup trx if we created it
      if (params.__manyToManyCreatedTrx && trx) {
        await trx.commit()
        delete params.__manyToManyTrx
        delete params.__manyToManyCreatedTrx
      }
      return context
    }

    try {
      for (const job of staged) {
        const { rel, items } = job as any as { rel: RelationConfig; items: any[] | null }
        // resolve sourceId:
        // - create: result should have created entity id (primary key). We'll assume it's `id`.
        // - patch/update: id may be in context.id or params.id; we stored earlier
        // - remove: job.sourceId set
        const sourceId = job.sourceId ?? (result && (result as any).id) ?? id ?? params.id
        if (!sourceId) {
          // nothing we can do
          continue
        }

        const joinTable = rel.joinTable
        const sourceKey = rel.sourceKey
        const targetKey = rel.targetKey
        const trxClient = trx || knex

        // If items === null -> treat as cleanup (remove all join rows)
        if (items === null) {
          await trxClient(joinTable).where(sourceKey, sourceId).del()
          continue
        }

        // Normalize incoming items into target ids. Items might already be ids,
        // or objects with { id } or strings that need lookup.
        const targetIds: any[] = []
        for (const item of items) {
          if (item === null || item === undefined) continue
          // If it's an object with id, take id
          if (typeof item === 'object' && item !== null) {
            if ('id' in item) targetIds.push((item as any).id)
            else if ('[id]' in item)
              targetIds.push((item as any)['[id]']) // unlikely
            else {
              // fallback: try to take 'value' or 'role_id'
              const maybeId = (item as any).value ?? (item as any)[targetKey] ?? null
              if (maybeId != null) targetIds.push(maybeId)
              else {
                // attempt string lookup if allowed
                if (rel.allowLookupByName && rel.targetTable) {
                  const lookupField = rel.targetLookupField ?? 'name'
                  const found = await trxClient(rel.targetTable).where(lookupField, item[lookupField]).first()
                  if (found) targetIds.push(found.id ?? found[lookupField])
                  else if (options.throwOnMissingTarget ?? true) {
                    throw new Error(`Related target not found: ${String(item)} in ${rel.targetTable}`)
                  }
                } else {
                  if (options.throwOnMissingTarget ?? true) {
                    throw new Error(`Invalid relation item: ${JSON.stringify(item)}`)
                  }
                }
              }
            }
          } else {
            // primitive (number or string) — assume it's a target id OR name if allowLookupByName
            if (rel.allowLookupByName && rel.targetTable && typeof item === 'string') {
              const lookupField = rel.targetLookupField ?? 'name'
              const found = await trxClient(rel.targetTable).where(lookupField, item).first()
              if (found) targetIds.push(found.id ?? found[lookupField])
              else if (options.throwOnMissingTarget ?? true) {
                throw new Error(`Related target not found: ${String(item)} in ${rel.targetTable}`)
              }
            } else {
              targetIds.push(item)
            }
          }
        }

        // Deduplicate
        const uniqueTargetIds = Array.from(new Set(targetIds.filter(Boolean)))

        // For create: just insert all entries ignoring duplicates (use insert ... on conflict do nothing when supported)
        if (method === 'create') {
          if (!uniqueTargetIds.length) continue
          const rows = uniqueTargetIds.map(tid => ({ [sourceKey]: sourceId, [targetKey]: tid }))
          // Use trx insert. If DB supports ON CONFLICT DO NOTHING (postgres), use raw to avoid duplicate PK errors.
          // Use knex raw for postgres ON CONFLICT
          const dialect = (knex.client.config && (knex.client.config.client as string)) || ''
          if (dialect.includes('pg')) {
            // build values list
            const cols = [sourceKey, targetKey]
            const insertQuery = knex(joinTable).insert(rows).toString()
            // for safety, use trx.raw with ON CONFLICT DO NOTHING
            await trxClient.raw(`${insertQuery} ON CONFLICT DO NOTHING`)
          } else {
            // try normal insert (wrap in try/catch to ignore duplicates)
            try {
              await trxClient(joinTable).insert(rows)
            } catch (err) {
              // swallow duplicate key errors (best-effort)
            }
          }
          continue
        }

        // For patch/update: sync join table: compute existing, compute toAdd and toRemove
        if (method === 'patch' || method === 'update') {
          // fetch existing target ids for this sourceId
          const existingRows = await trxClient(joinTable).select(targetKey).where(sourceKey, sourceId)
          const existingIds = existingRows.map((r: any) => r[targetKey])
          // compute additions
          const toAdd = uniqueTargetIds.filter(t => !existingIds.includes(t))
          const toRemove = existingIds.filter((e: any) => !uniqueTargetIds.includes(e))

          // perform deletions
          if (toRemove.length) {
            await trxClient(joinTable).where(sourceKey, sourceId).whereIn(targetKey, toRemove).del()
          }
          // perform inserts for additions
          if (toAdd.length) {
            const rows = toAdd.map((t: any) => ({ [sourceKey]: sourceId, [targetKey]: t }))
            // same collision-safe insert as above
            const dialect = (knex.client.config && (knex.client.config.client as string)) || ''
            if (dialect.includes('pg')) {
              const insertQuery = knex(joinTable).insert(rows).toString()
              await trxClient.raw(`${insertQuery} ON CONFLICT DO NOTHING`)
            } else {
              try {
                await trxClient(joinTable).insert(rows)
              } catch (err) {
                // ignore duplicate
              }
            }
          }
          continue
        }

        // For remove (cleanup), already handled above
      }

      // commit trx we created
      if (params.__manyToManyCreatedTrx && trx) {
        await trx.commit()
        delete params.__manyToManyTrx
        delete params.__manyToManyCreatedTrx
      }
    } catch (err) {
      // rollback if we created the tx
      if (params.__manyToManyCreatedTrx && trx) {
        await trx.rollback()
        delete params.__manyToManyTrx
        delete params.__manyToManyCreatedTrx
      }
      throw err
    }

    return context
  }

  return { before, after }
}
