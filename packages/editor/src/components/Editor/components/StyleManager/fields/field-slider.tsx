import type { PropertySlider } from "grapesjs";
import { Slider } from "@repo/ui/components/ui/slider";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { cn } from "@repo/ui/lib/utils";

import { FIELD_H } from "../field-kind";

/**
 * The slider — `opacity` is the only property that reaches it today.
 *
 * Three things it gets wrong if you write the obvious version, all of which it
 * used to:
 *
 * 1. **An unset property is not zero.** `parseFloat(value) || 0` rendered a
 *    never-touched `opacity` at the far left, which reads as "this element is
 *    invisible" when nothing has been set at all. The default (`1`) is what the
 *    element actually renders at.
 * 2. **A drag is one edit, not sixty.** Every intermediate position went through
 *    a plain `upValue`, so dragging from 1 to 0 left a few dozen undo entries and
 *    Cmd+Z became useless. `partial: true` while moving and one stored write on
 *    release is the same split `CommandComponentDrag` uses on the canvas, and it
 *    is what GrapesJS' own slider does (`grapes.mjs`, `PropertySlider`).
 * 3. **A keyword is not a number.** `parseFloat("inherit")` is `NaN`, so the
 *    handle sat at 0 and the first nudge silently replaced the keyword. There is
 *    no honest slider position for `inherit`, so the value field beside it owns
 *    that case and this one starts from the default instead.
 */
export default function FieldSlider({
  prop,
  value,
  defValue,
  ownValue,
  inheritedValue,
}: BaseFieldProps<PropertySlider>) {
  const min = prop.getMin();
  const max = prop.getMax();
  const step = prop.getStep();

  /**
   * The first of these that is actually a number: what is set here, what is
   * inherited, then the default. A keyword falls through all three to the
   * default, which is the only position that is not a lie.
   */
  const position = [ownValue, inheritedValue, value, defValue]
    .map((candidate) => parseFloat(String(candidate ?? "")))
    .find((parsed) => Number.isFinite(parsed));

  return (
    // A bare `Slider` is a 16px thumb in a panel of 32px rows, which is what made
    // the column read as broken rhythm rather than as a lighter control.
    <div className={cn("flex w-full items-center", FIELD_H)}>
      <Slider
        value={[position ?? min ?? 0]}
        min={min}
        max={max}
        step={step}
        // A string, so the property's own parser sees what it expects rather than
        // a number that `handleChange`'s empty check can never match.
        onValueChange={(next) =>
          prop.upValue(String(next[0]), { partial: true })
        }
        onValueCommit={(next) => prop.upValue(String(next[0]))}
      />
    </div>
  );
}
