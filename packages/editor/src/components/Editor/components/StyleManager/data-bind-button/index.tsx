import { useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  editorContentFields,
  type ContentFieldDef,
} from "../../../../../content-fields";
import {
  collectSources,
  type BindableSource,
  type RepeatScope,
} from "../../ContentBinding/bindable-sources";
import { ContentBindButton } from "../../ContentBinding/content-bind-button";

interface DataBindingButtonProps {
  isDataBound: boolean;
  boundPath?: string;
  boundKey?: string;
  /** The enclosing repeats, from `useStyleDataBinding`. Empty outside one. */
  repeats?: RepeatScope[];
  onBind: (dsId: string, recordId: string, propName: string) => void;
  onBindInRepeat: (collectionId: string, path: string) => void;
  onClear: () => void;
}

/**
 * The bind affordance on a style property (`color`, `background-color`).
 *
 * ## It renders the trait picker, and used not to
 *
 * This was a bespoke three-level menu that walked `DataSources.getAll()` and listed
 * each record's **own attribute keys**. Content fields live in the reserved source's
 * `schema`, and that record is created empty — it only ever gains keys for fields
 * carrying a `default` or a sample value someone typed. So a designer who had just
 * declared `primaryColour` saw `content → values → ∅`, while the *trait* picker
 * listed it immediately. Same editor, same field, two answers.
 *
 * `ContentBindButton` already solved this: content fields flat from the schema, every
 * other source as source → record → field, real labels, the current binding
 * highlighted, and a *Remove binding* item. Rendering it here is one picker instead
 * of two, and it inherits every future fix.
 *
 * ## The repeat tier, and the two channels behind it
 *
 * *This repeat* is offered here exactly as in the trait panel — but a column
 * binding cannot be written the way a root binding is. A style write lands in a
 * **CSS rule**, a `CssRule` has no `collectionsStateMap`, and every row of a repeat
 * shares the template's id: measured, one rule holding whichever row resolved last,
 * on every row. So `useStyleDataBinding` sends a column to the per-element attribute
 * channel and a root path to the rule ([ADR 0038]). The picker does not need to know
 * which — it reports the tier and the hook picks the channel.
 */
export default function DataBindingButton({
  isDataBound,
  boundPath,
  boundKey,
  repeats = [],
  onBind,
  onBindInRepeat,
  onClear,
}: DataBindingButtonProps) {
  const editor = useEditor();
  const [contentFields, setContentFields] = useState<ContentFieldDef[]>([]);
  const [sources, setSources] = useState<BindableSource[]>([]);

  useEffect(() => {
    if (!editor) return;
    const read = () => {
      setContentFields(editorContentFields(editor));
      setSources(collectSources(editor));
    };
    editor.on("data", read);
    read();
    return () => {
      editor.off("data", read);
    };
  }, [editor]);

  return (
    <ContentBindButton
      contentFields={contentFields}
      sources={sources}
      repeats={repeats}
      boundPath={isDataBound ? boundPath : undefined}
      // The real key, not a fabricated one: a column binding carries no source or
      // record in its path, so `caption` on one repeat and `caption` on another are
      // only distinguishable through `bindKey`.
      boundKey={isDataBound ? boundKey : undefined}
      onBindInRepeat={onBindInRepeat}
      onBindContentField={(fieldName) =>
        onBind(CONTENT_DS_ID, CONTENT_RECORD_ID, fieldName)
      }
      onBindPath={(path) => {
        const [dsId, recordId, ...rest] = path.split(".");
        if (!dsId || !recordId || rest.length === 0) return;
        onBind(dsId, recordId, rest.join("."));
      }}
      onClear={onClear}
    />
  );
}
