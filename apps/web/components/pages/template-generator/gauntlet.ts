import { renderProjectData } from "@repo/editor/render";
import { validateProject, type ProjectProblem } from "@repo/editor/spec";
import type { ProjectData } from "grapesjs";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";

/**
 * The gates a generated project passes before it is written down.
 *
 * The pure ones live in `@repo/editor/spec` and run anywhere. **The one that
 * matters lives here**, because it needs `grapesjs` and the runtime plugins, and
 * those are in `apps/web`.
 *
 * ## Why the render is the real gate
 *
 * `TemplateDataSchema` types `pages` as `array<object>`. It rejects an extra
 * top-level key and essentially nothing else — so "it validates" says almost
 * nothing about whether it renders. Most of what makes a project correct is
 * invariant, not shape: a string `components` six levels down, a component type
 * no production plugin registers, a binding that resolves to nothing.
 *
 * Running the actual headless renderer at `production` and requiring non-empty
 * HTML **and** CSS catches that whole class at once. It is the same technique that
 * proved the block-locking change left published output byte-identical, and the
 * same one that caught the spec example's broken font declaration.
 */

export type RenderCheck =
  | { ok: true; html: string; css: string }
  | { ok: false; problem: ProjectProblem };

/**
 * Render the project the way the published page will.
 *
 * Empty CSS is a failure, not a curiosity: it is what a page looks like when
 * every style was dropped, which is exactly the Tailwind-parity bug in a
 * different costume.
 */
export const renderCheck = (project: unknown): RenderCheck => {
  try {
    const { html, css } = renderProjectData(project as ProjectData, {
      plugins: UNDANGON_RUNTIME_PLUGINS,
      env: "production",
    });

    if (!html.trim()) {
      return {
        ok: false,
        problem: {
          gate: "envelope",
          message:
            "The project renders to empty HTML. Check that `pages[0].frames[0].component` holds a `wrapper` with sections inside it.",
        },
      };
    }

    if (!css.trim()) {
      return {
        ok: false,
        problem: {
          gate: "envelope",
          message:
            "The project renders no CSS at all. At minimum the `:root` palette rule should be present in `styles`.",
        },
      };
    }

    return { ok: true, html, css };
  } catch (error) {
    // The commonest cause is a string `components` — `DOMParser is not defined`.
    // That should have been caught by the pure gate, so reaching here means
    // either a new failure mode or a hole in `validateProject`.
    return {
      ok: false,
      problem: {
        gate: "html-string",
        message: `The headless renderer threw: ${error instanceof Error ? error.message : String(error)}. This is what the published page would do.`,
      },
    };
  }
};

export type GauntletResult = {
  problems: ProjectProblem[];
  html?: string;
  css?: string;
};

/**
 * Every gate, cheapest first, stopping before the render if the pure ones fail.
 *
 * Short-circuiting is not an optimisation — a project with a string `components`
 * makes the renderer throw, and that exception says less than the pure gate's
 * message, which names the offending path.
 */
export const runGauntlet = (project: unknown): GauntletResult => {
  const problems = validateProject(project);
  if (problems.length) return { problems };

  const render = renderCheck(project);
  if (!render.ok) return { problems: [render.problem] };

  return { problems: [], html: render.html, css: render.css };
};
