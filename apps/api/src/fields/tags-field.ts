import type { Field } from 'payload'

export const TagsField = (props?: { defaultValue?: string[] }): Field => {
  const { defaultValue = [] } = props || {}
  return {
    name: 'tags',
    type: 'json', // Natively handles JSON data structures like arrays of strings
    admin: {
      components: {
        Field: '@/components/fields/creatable-select#CreatableSelect',
      },
    },
    typescriptSchema: [
      ({ jsonSchema }) => ({
        ...jsonSchema,
        type: 'array',
        items: {
          type: 'string',
        },
      }),
    ],
    defaultValue: defaultValue,
    hooks: {
      beforeChange: [
        async ({ value, req }) => {
          // 1. Ensure we are processing a valid array of strings
          if (!Array.isArray(value)) return value

          // 2. Loop through each tag string from the custom select component
          await Promise.all(
            value.map(async (tagString: unknown) => {
              if (typeof tagString !== 'string') return

              const cleanTag = tagString.trim()
              if (!cleanTag) return

              // Generate a clean URL-friendly slug
              const slug = cleanTag.toLowerCase().replace(/\s+/g, '-')

              // 3. Query the 'tags' collection to check if the tag already exists
              const existingTag = await req.payload.find({
                collection: 'tags',
                where: {
                  slug: { equals: slug },
                },
                limit: 1,
              })

              // 4. If it doesn't exist, create it in your global tags collection
              if (existingTag.docs.length === 0) {
                try {
                  await req.payload.create({
                    collection: 'tags',
                    data: {
                      name: cleanTag,
                      slug: slug,
                    },
                  })
                } catch (err) {
                  // Gracefully catch unique validation race conditions
                  console.error(`Failed to auto-create tag: ${cleanTag}`, err)
                }
              }
            }),
          )

          // 5. Keep saving the original flat string array in the JSON column
          return value
        },
      ],
    },
  }
}
