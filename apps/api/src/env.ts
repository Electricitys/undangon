import z from 'zod'

const schema = z.object({
  PAYLOAD_SECRET: z.string(),
  SERVER_URL: z.string(),
  DATABASE_TYPE: z.union([z.literal('postgres'), z.literal('sqlite')]),
  POSTGRES_URI: z.string(),
  POSTGRES_PUSH: z.coerce.boolean(),
  SQLITE_URI: z.string(),
  SQLITE_PUSH: z.coerce.boolean(),
})

export function envConfigure() {
  console.log(`[APP] Verify environment variable.`)
  const env = schema.parse(process.env)

  console.log(`[APP] Env:\n`, env)
}
