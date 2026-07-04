import type { PropertySlider } from "grapesjs";
import { Slider } from "@repo/ui/components/ui/slider";
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldSlider({
  prop,
  value,
  onChange,
}: BaseFieldProps<PropertySlider>) {
  return (
    <Slider
      value={[parseFloat(value) || 0]}
      min={prop.getMin()}
      max={prop.getMax()}
      step={prop.getStep()}
      onValueChange={(v) => onChange(v[0])}
    />
  );
}
