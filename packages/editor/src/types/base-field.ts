import type { Property } from "grapesjs";

export interface BaseFieldProps<T extends Property = Property> {
  prop: T;
  value: string;
  localValue: string;
  defValue: string;
  valueWithDef?: string;
  onChange: (val: any) => void;
  handleChange: (val: string) => void;
  /**
   * The value set **at the breakpoint being edited**, or `""`.
   *
   * Not the same as `value`. GrapesJS puts an inherited value into the property
   * too — `StyleManager.__upProp` falls back to `parentStyles`, and under
   * mobile-first the base rule is a parent of the Laptop rule — so a field that
   * cannot tell the two apart shows a Tablet value while editing Mobile, and
   * clearing looks like it did nothing. See [ADR 0031].
   */
  ownValue?: string;
  /** The value coming from a wider breakpoint or a less specific rule, or `""`. */
  inheritedValue?: string;
  /**
   * Write a value the **property cannot hold** — `calc()`, `var()`, an unknown
   * unit, a keyword the property does not list.
   *
   * `PropertyNumber.parseValue` turns any of those into `''`, and `''` deletes
   * the declaration, so these have to bypass the property and land on the rule
   * directly. Injected rather than done in the field, because it needs the editor
   * and every `useEditor` variant throws outside the provider.
   */
  onRaw?: (value: string) => void;
}
