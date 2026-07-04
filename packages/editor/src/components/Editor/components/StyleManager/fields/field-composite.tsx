import type { PropertyComposite } from "grapesjs";
import StylePropertyField from "../style-property-field"; // Adjust import path
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldComposite({
  prop,
}: BaseFieldProps<PropertyComposite>) {
  return (
    <div className="flex flex-wrap py-2 border rounded">
      {prop.getProperties().map((childProp) => (
        <StylePropertyField key={childProp.getId()} prop={childProp} />
      ))}
    </div>
  );
}
