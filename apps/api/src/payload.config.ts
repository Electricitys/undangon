// storage-adapter-import-placeholder
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Teams } from './collections/Teams'
import { Plans } from './collections/Plans'
import { Tags } from './collections/Tags'
import { Templates } from './collections/Templates'
import { Invitations } from './collections/Invitations'
import { openapi, scalar } from 'payload-oapi'
import { isDev, isTest } from './utils/helper'
import { Config } from './payload-types'
import { SettingsGlobal } from './collections/Settings.global'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { Blocks } from './collections/Blocks'
import { seed } from './seeds'
import packageData from '../package.json' with { type: 'json' }
import { Keys } from './collections/Keys'
import { MediaThumbnails } from './collections/MediaThumbnails'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const dbAdapter = () => {
  if (process.env.DATABASE_TYPE === 'sqlite') {
    return sqliteAdapter({
      push: process.env.NODE_ENV === 'development' && process.env.SQLITE_PUSH === 'true',
      client: {
        url: process.env.SQLITE_URI || '',
      },
    })
  }
  return postgresAdapter({
    push: process.env.NODE_ENV === 'development' && process.env.POSTGRES_PUSH === 'true',
    pool: {
      connectionString: process.env.POSTGRES_URI || '',
    },
  })
}

export default buildConfig({
  telemetry: false,
  admin: {
    avatar: { Component: './components/graphics/profile-picture#ProfilePicture' },
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  globals: [SettingsGlobal],
  collections: [Users, Media, MediaThumbnails, Keys, Teams, Plans, Tags, Templates, Invitations, Blocks],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
    declare: false,
  },
  db: dbAdapter(),
  sharp: sharp,
  plugins: [
    // storage-adapter-placeholder
    openapi({
      enabled: isDev || !isTest,
      openapiVersion: '3.0',
      metadata: { title: 'Dev API', version: packageData.version },
    }),
    scalar({ enabled: isDev || !isTest }),
  ],
  async onInit(payload) {
    payload.logger.info('Payload Admin Initialized')
    await seed(payload)
  },
  cors: '*',
})

declare module 'payload' {
  export interface GeneratedTypes extends Config {}
}
