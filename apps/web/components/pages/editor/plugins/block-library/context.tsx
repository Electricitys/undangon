"use client";

import { createContext, useContext } from "react";
import type { BlockHost } from "./types";

/**
 * What the editor is editing right now.
 *
 * Supplied by `ResourceEditor` because only it knows whether this canvas is an
 * invitation or a template. The library plugin needs it for one reason: a block
 * usage row has to name the host it was inserted into, and that fact is knowable
 * only at insert time.
 *
 * Absent context is a supported state — the plugin still lists and inserts, and
 * the usage row simply carries no host. A missing royalty *attribution* is worse
 * than nothing, but a refused insert would be worse still.
 */
export const BlockHostContext = createContext<BlockHost | null>(null);

export const useBlockHost = (): BlockHost | null => useContext(BlockHostContext);
