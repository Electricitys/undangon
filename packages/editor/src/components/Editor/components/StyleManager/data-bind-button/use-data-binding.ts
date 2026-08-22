import { useCallback, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import { getCurrentDeviceMedia } from "../../../../../helper/device-medias";
import {
  boundStyleAttr,
  boundStyleProperty,
} from "../../../../../render/bound-styles";
import {
  bindKey,
  bindTargets,
  collectEnclosingRepeats,
  sameList,
  type RepeatScope,
} from "../../ContentBinding/bindable-sources";
import { editorContentFields } from "../../../../../content-fields";

/** The resolver shape a bound style declaration holds. */
type StyleResolver = {
  type: string;
  path: string;
  defaultValue?: string;
  collectionId?: string;
  variableType?: string;
};

/**
 * Reading and writing a `data-variable` on a style property.
 *
 * ## Two channels, and the tier decides which
 *
 * **A root binding writes a CSS rule.** `avoidInlineStyle` is on, so
 * `Component.setStyle` delegates to `cc.setIdRule` and the resolver is recorded on
 * the **`CssRule`** (`CssRule` extends `StyleableModel`, and the component's own
 * style watcher is destroyed). That is the better home where it works: a rule is
 * per breakpoint, per state, and keeps the declaration out of the markup.
 *
 * **A repeat-column binding writes an attribute**, because a rule cannot be per row:
 * it has no `collectionsStateMap`, and every row of a repeat shares the template's
 * id — measured, one rule holding whichever row resolved last, on every row. So a
 * column binding is stored as `data-srg-style-<property>` and hoisted back into a
 * declaration by `render/bound-styles.ts` and `plugins/BoundStyles` ([ADR 0038]).
 *
 * Reading checks both, rule first.
 *
 * ⚠️ **Which rule** matters: `Component._getStyleRule()` takes no state or media, so
 * it always answers with the *base* rule — a binding made on Tablet was invisible
 * and the button never lit. `Css.getIdRule` with the selected device's `mediaText`
 * is the same call `breakpoint/breakpoint-styles.ts` makes.
 */
export function useStyleDataBinding(propertyName: string) {
  const editor = useEditor();
  const selected = editor.getSelected();

  const [boundData, setBoundData] = useState<StyleResolver | null>(null);
  const [repeats, setRepeats] = useState<RepeatScope[]>([]);
  const isDataBound = !!boundData;

  /** The rule this property is actually being edited on. */
  const rule = useCallback(() => {
    const componentId = editor.getSelected()?.getId();
    if (!componentId) return undefined;
    return editor.Css.getIdRule(componentId, {
      mediaText: getCurrentDeviceMedia(editor)?.mediaText ?? "",
      state: editor.Selectors.getState() || "",
    });
  }, [editor]);

  const updateState = useCallback(() => {
    const fromRule = (
      rule()?.get("__data_values") as
        | { style?: Record<string, StyleResolver | undefined> }
        | undefined
    )?.style?.[propertyName];

    if (fromRule) {
      setBoundData(fromRule);
      return;
    }

    // The per-element channel. Read from the resolver bag rather than from
    // `getAttributes()`, which holds the *resolved* string once a record answers.
    const component = editor.getSelected();
    const attributeResolvers = (
      component as unknown as {
        dataResolverWatchers?: {
          getValueOrResolver: (key: string) => Record<string, unknown>;
        };
      } | null
    )?.dataResolverWatchers?.getValueOrResolver("attributes");

    const fromAttribute = attributeResolvers?.[boundStyleAttr(propertyName)];
    setBoundData(
      fromAttribute && typeof fromAttribute === "object"
        ? (fromAttribute as StyleResolver)
        : null,
    );
  }, [rule, propertyName, editor]);

  useEffect(() => {
    const sync = () => {
      updateState();
      // ⚠️ `component:selected` as well as `data`: a repeat scope is derived from
      // the selection's **ancestors**, so it changes with no data event at all.
      // Through the identity guard, because the common event here is a sample-value
      // write that changes no definition — without it every keystroke re-renders
      // every row of the panel.
      const scopes = collectEnclosingRepeats(
        editor.getSelected(),
        editorContentFields(editor),
      );
      setRepeats((current) => (sameList(current, scopes) ? current : scopes));
    };

    sync();
    const events = `component:styleUpdate:${propertyName} component:selected component:update:attributes device:select data data:add data:remove data:update data:path`;
    editor.on(events, sync);
    return () => {
      editor.off(events, sync);
    };
  }, [updateState, editor, propertyName]);

  /** Bind to a root `sourceId.recordId.fieldName` path — a CSS rule. */
  const bindData = (dsId: string, recordId: string, propName: string) => {
    if (!selected) return;
    const dataVarPayload = {
      type: "data-variable",
      path: `${dsId}.${recordId}.${propName}`,
      // Every other binding site carries this, for the same reason: an unresolved
      // value must render as nothing rather than as the literal path.
      defaultValue: "",
    };
    selected.addStyle({ [propertyName]: dataVarPayload });
    editor.trigger("component:styleUpdate", selected, {
      style: { [propertyName]: dataVarPayload },
    });
    editor.trigger(`component:styleUpdate:${propertyName}`, selected, {
      style: { [propertyName]: dataVarPayload },
    });
  };

  /**
   * Bind to a column of the row an enclosing repeat is rendering.
   *
   * The attribute channel, never a rule — see the docblock. `path` is the bare
   * column name; resolution goes through the collection's per-row state.
   */
  const bindInRepeat = (collectionId: string, path: string) => {
    if (!selected) return;
    const resolver = {
      type: "data-variable",
      collectionId,
      variableType: "currentItem",
      path,
      defaultValue: "",
    };
    // ⚠️ Every target, not just the selection. `attributes` is a per-instance symbol
    // override *because* it holds a resolver, so a write on the clicked row does not
    // reach its siblings — measured. See `bindTargets`.
    for (const target of bindTargets(editor, selected)) {
      target.addAttributes({ [boundStyleAttr(propertyName)]: resolver } as never);
    }
    editor.trigger(`component:styleUpdate:${propertyName}`, selected, {
      style: { [propertyName]: resolver },
    });
  };

  /**
   * Removes whichever channel holds the binding.
   *
   * The rule side has to be written empty rather than deleted out of
   * `__data_values`: doing that behind Backbone's back left the declaration in place
   * and the resolver subscribed, so it re-applied on the next record change.
   */
  const clearBinding = () => {
    if (!selected) return;

    const attribute = boundStyleAttr(propertyName);
    if (selected.getAttributes()[attribute] !== undefined) {
      // Same fan-out as the write, for the same reason.
      for (const target of bindTargets(editor, selected)) {
        target.removeAttributes(attribute);
      }
    } else {
      selected.addStyle({ [propertyName]: "" });
      editor.trigger("component:styleUpdate", selected, {
        style: { [propertyName]: "" },
      });
    }

    editor.trigger(`component:styleUpdate:${propertyName}`, selected, {
      style: { [propertyName]: "" },
    });
  };

  return {
    isDataBound,
    boundData,
    boundPath: boundData?.path,
    /** Identity of the current binding — a column's path alone cannot express it. */
    boundKey: boundData
      ? bindKey({
          collectionId: boundData.collectionId,
          variableType: boundData.variableType,
          path: boundData.path,
        })
      : undefined,
    /** The enclosing repeats, innermost first. Empty outside one. */
    repeats,
    bindData,
    bindInRepeat,
    clearBinding,
  };
}

export { boundStyleProperty };
