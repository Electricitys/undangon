"use client";

import { useEditorMaybe } from "@grapesjs/react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  EMPTY_BREAKPOINT_STYLES,
  readBreakpoints,
  type BreakpointStylesValue,
} from "./breakpoint-styles";

const BreakpointStylesContext = createContext<BreakpointStylesValue>(
  EMPTY_BREAKPOINT_STYLES,
);

/**
 * The events after which a breakpoint's declarations can differ from what we
 * last read. `StylesProvider` already rebuilds the panel on `style:custom`, but
 * that fires from the Style Manager's own bookkeeping — these are the writes.
 */
const INVALIDATING_EVENTS = [
  "styleable:change",
  "component:styleUpdate",
  "component:selected",
  "component:deselected",
  "device:select",
  "selector:state",
  "undo",
  "redo",
].join(" ");

/**
 * Reads the selected component's rule once per breakpoint, for the whole panel.
 *
 * A provider rather than a hook per field because it is the difference between
 * three `Css.getIdRule` calls per render and roughly two hundred — see
 * `readBreakpoints`.
 */
export function BreakpointStylesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const editor = useEditorMaybe();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!editor) return;
    const bump = () => setVersion((n) => n + 1);
    editor.on(INVALIDATING_EVENTS, bump);
    return () => {
      editor.off(INVALIDATING_EVENTS, bump);
    };
  }, [editor]);

  const value = useMemo(
    () => (editor ? readBreakpoints(editor) : EMPTY_BREAKPOINT_STYLES),
    // `version` is the dependency that matters: the editor identity never
    // changes, the rules underneath it do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, version],
  );

  return (
    <BreakpointStylesContext.Provider value={value}>
      {children}
    </BreakpointStylesContext.Provider>
  );
}

/** Empty outside the provider, so a field rendered standalone simply shows nothing. */
export const useBreakpointStyles = () => useContext(BreakpointStylesContext);
