import { GlobalConfig } from 'payload'

export const SettingsGlobal: GlobalConfig = {
  slug: 'settings-global',
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'publicApiKey',
      type: 'text',
      required: true,
    },
    {
      name: 'privateApiKey',
      type: 'text',
      required: true,
    },
  ],
}
