'use client'

import * as React from 'react'
import { useField } from '@payloadcms/ui'
import RSCreatableSelect from 'react-select/creatable'
import { TextFieldClientComponent } from 'payload'

interface Option {
  label: string
  value: string
}

export const CreatableSelect: TextFieldClientComponent = ({ path }) => {
  // 1. Value is now natively a flat array of strings: e.g., ['javascript', 'typescript']
  const { value = [], setValue } = useField<string[]>({ path })

  const [options, setOptions] = React.useState<Option[]>([])

  // 2. Map primitive strings straight into React-Select options
  const currentValues = (value || []).map((stringValue) => ({
    label: options.find((o) => o.value === stringValue)?.label || stringValue,
    value: stringValue,
  }))

  // 3. Save updates back as a flat array of string primitives
  const handleChange = (selectedOptions: any) => {
    const nextOptions = (selectedOptions || []) as Option[]
    const flatStringArray = nextOptions.map((opt) => opt.value)
    setValue(flatStringArray)
  }

  const onCreateOption = (inputValue: string) => {
    const cleanValue = inputValue.toLowerCase().trim().replace(/\s+/g, '-')
    const newOption = { label: inputValue, value: cleanValue }

    setOptions((prev) => [...prev, newOption])
    setValue([...value, cleanValue]) // Append string value directly
  }

  return (
    <div className="field-type json" style={{ marginBottom: '20px' }}>
      <label className="field-label" style={{ marginBottom: '5px', display: 'block' }}>
        Tags
      </label>
      <RSCreatableSelect
        isMulti
        isClearable
        options={options}
        value={currentValues}
        onChange={handleChange}
        onCreateOption={onCreateOption}
        styles={{
          control: (base) => ({ ...base, backgroundColor: 'var(--theme-input-bg, #fff)' }),
          menu: (base) => ({ ...base, backgroundColor: 'var(--theme-input-bg, #fff)', zIndex: 99 }),
          multiValue: (base) => ({
            ...base,
            backgroundColor: 'var(--theme-elevation-100, #f1f5f9)',
          }),
          multiValueLabel: (base) => ({ ...base, color: 'var(--theme-text, #000)' }),
        }}
      />
    </div>
  )
}
