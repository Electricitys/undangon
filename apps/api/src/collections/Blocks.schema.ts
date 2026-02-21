import { JSONField } from 'payload'

export const blocksDataJSONSchema: JSONField['jsonSchema'] = {
  uri: 'a://b/foo.json', //dummy
  fileMatch: ['a://b/foo.json'], //dummy
  schema: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      label: { type: 'string' },
      content: { type: 'string' },
      attributes: {
        type: 'object',
        properties: {
          class: {
            type: 'string',
          },
        },
        additionalProperties: true,
      },
    },
    required: ['id', 'label', 'content'],
    additionalProperties: false,
  },
}
