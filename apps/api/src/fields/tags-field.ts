import type { Field } from 'payload'

export const TagsField: Field = {
  name: 'tags',
  type: 'json', // Natively handles JSON data structures like arrays of strings
  admin: {
    components: {
      // Registers your custom UI component
      Field: '@/components/fields/creatable-select#CreatableSelect',
    },
  },
  // Setting a default prevents the field from breaking as 'undefined' in your component
  defaultValue: [],
}
