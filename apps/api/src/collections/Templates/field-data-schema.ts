import { JSONField } from 'payload'

export const TemplateDataSchema: JSONField['jsonSchema'] = {
  uri: 'a://b/foo.json', //dummy
  fileMatch: ['a://b/foo.json'], //dummy
  schema: {
    type: 'object',
    properties: {
      dataSources: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            records: { type: 'array', items: { type: 'object' } },
          },
        },
      },
      pages: { type: 'array', items: { type: 'object' } },
      styles: { type: 'array', items: { type: 'object' } },
      symbols: { type: 'array', items: { type: 'object' } },
    },
    required: ['dataSources', 'pages'],
    additionalProperties: false,
  },
}
