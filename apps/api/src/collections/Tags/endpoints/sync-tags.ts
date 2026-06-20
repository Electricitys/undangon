import { sql } from '@payloadcms/db-postgres'
import { PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'

const paramsSchema = z.object({
  collection: z.string(),
})

export const tagsSyncHandler: PayloadHandler = async (req) => {
  try {
    const { searchParams } = req

    const targetCollection = paramsSchema.parse({
      collection: searchParams.get('collection'),
    }).collection // e.g., 'media', 'templates', 'invitations'

    if (!targetCollection) {
      return Response.json(
        { errors: [{ message: 'Missing collection query parameter' }] },
        { status: 400 },
      )
    }

    const db: any = req.payload.db

    // Fallback check to ensure Drizzle engine is properly initialized
    if (!db.drizzle || !db.tables) {
      return Response.json(
        { errors: [{ message: 'Drizzle engine adapter not loaded' }] },
        { status: 500 },
      )
    }

    // Fetch the underlying Drizzle table mapping dynamically using the collection slug
    const targetTable = db.tables[targetCollection]
    if (!targetTable) {
      return Response.json(
        { errors: [{ message: `Collection table "${targetCollection}" not found` }] },
        { status: 404 },
      )
    }

    /**
     * NATIVE POSTGRESQL JSONB OPTIMIZATION via DRIZZLE ORM
     * We safely isolate 'jsonb_array_elements_text' inside a SQL template literal string
     * to safely flatten and extract your JSON string arrays.
     */
    const distinctQuery = await db.drizzle.execute(
      sql`
        SELECT DISTINCT jsonb_array_elements_text(${targetTable.tags}) AS tag
        FROM ${targetTable}
        WHERE ${targetTable.tags} IS NOT NULL
          AND jsonb_typeof(${targetTable.tags}) = 'array'
          AND jsonb_array_length(${targetTable.tags}) > 0
      `,
    )

    // Extract array strings and remove empty strings or whitespace variations
    const databaseTags: string[] = distinctQuery.rows
      .map((row: any) => row.tag?.trim())
      .filter(Boolean)

    if (databaseTags.length === 0) {
      return Response.json({ success: true, insertedCount: 0, message: 'No source tags found.' })
    }

    // Pull all tags that already exist in the system to prevent unnecessary conflict writes
    const existingTagsDocs = await req.payload.find({
      collection: 'tags',
      limit: 10000,
      select: { name: true },
    })
    const existingNames = new Set(existingTagsDocs.docs.map((doc: any) => doc.name))

    // Filter out strings that are already present in the tags collection
    const itemsToInsert = databaseTags.filter((tag) => !existingNames.has(tag))

    // Bulk write the new entries sequentially safely
    let insertedCount = 0
    for (const newTag of itemsToInsert) {
      try {
        await req.payload.create({
          collection: 'tags',
          data: {
            name: newTag,
            slug: newTag.toLowerCase().trim().replace(/\s+/g, '-'), // Automatically generate required slug
          },
        })
        insertedCount++
      } catch (_err) {
        // Gracefully handle any race condition unique violations
      }
    }

    return Response.json({
      success: true,
      scannedDistinctCount: databaseTags.length,
      insertedCount: insertedCount,
      totalTagsInSystem: existingNames.size + insertedCount,
    })
  } catch (error: any) {
    console.error('Drizzle Sync Endpoint Error:', error)
    if (error instanceof ZodError) {
      return Response.json(
        {
          message: 'Bad request: ZodError',
          errors: error?.issues,
        },
        { status: 400 }, // Changed status from 500 to 400 since Zod errors represent bad client input
      )
    }
    return Response.json(
      {
        errors: [
          {
            message: error?.message || 'Database sync execution failure',
          },
        ],
      },
      { status: 500 },
    )
  }
}
