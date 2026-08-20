import { Component, Editor } from "grapesjs";

export interface DataSourceOptions {
  data: Record<string, any>;
}

/**
 * Whether this component's `src` is bound, rather than a literal path.
 *
 * The prop holds the *resolved* string once resolution has run, so the resolver
 * itself has to be read back out of the watcher — the same public accessor
 * `use-content-binding.ts` reads for the bind picker.
 *
 * Exported because the asset picker has to ask the same question: writing a
 * plain string onto a key that holds a resolver is exactly the write that
 * silently unbinds, which is why `onActive` below refuses it too.
 */
export const hasBoundSrc = (model: Component): boolean => {
  const resolvers = model.dataResolverWatchers?.getValueOrResolver?.("props") as
    | Record<string, unknown>
    | undefined;
  const src = resolvers?.src as { type?: unknown } | undefined;
  return !!src && typeof src === "object" && src.type === "data-variable";
};

/** The src the DOM should show — resolved, per this component instance. */
const srcForEl = (model: Component): string =>
  (model as unknown as { getSrcResult: () => string }).getSrcResult() || "";

type ImageViewLike = {
  model: Component;
  el: HTMLElement;
  updateClasses: () => void;
};

/** A video view, which keeps the element it actually plays in a second field. */
type MediaViewLike = ImageViewLike & {
  videoEl?: HTMLMediaElement;
};

/**
 * Writes the resolved src onto this view's OWN element.
 *
 * The stock `ComponentImageView.updateSrc` is one line —
 * `model.addAttributes({ src: model.getSrcResult() })` — and that single write
 * into the *model* is the root of two bugs, both measured:
 *
 * 1. **Every row of a repeat shows the same picture.** A collection's rows are
 *    symbol instances. GrapesJS marks a `src` *prop* holding a collection
 *    resolver as per-instance (`getSymbolOverride()` → `['locked','layerable','src']`),
 *    so each row resolves correctly — and then writes its answer into
 *    `attributes`, which is **not** per-instance. Last row wins:
 *
 *    ```
 *    per-row getSrcResult() : ['/a.jpg', '/b.jpg', '/c.jpg']
 *    attributes after view  : ['/c.jpg', '/c.jpg', '/c.jpg']
 *    ```
 *
 * 2. **Every bound image silently unbinds on its second load** — repeat or not.
 *    The poisoned `attributes.src` is *saved*; `ComponentImage`'s constructor
 *    copies `attributes.src` over the `src` prop on load; and
 *    `ModelResolverWatcher.updateListeners` drops a key's resolver listener as
 *    soon as that key is set to a plain string. So the resolver is gone from the
 *    document and the image stops tracking its field for good:
 *
 *    ```
 *    saved after view : {"attributes":{"src":"/hero.jpg"},"src":{…resolver}}
 *    reloaded, resaved: {"attributes":{"src":"/hero.jpg"}}      ← resolver gone
 *    ```
 *
 * Writing the element instead of the model fixes both at once, and leaves the
 * invariant that makes the constructor copy harmless: **an image model never
 * carries a resolved `src` attribute.**
 *
 * Output is unchanged. `ComponentImage.getAttrToHTML` already prefers the prop,
 * and all three shapes were checked to emit the same markup:
 *
 * ```
 * attr only : <img src="/x.jpg"/>
 * prop only : <img src="/x.jpg"/>
 * both same : <img src="/x.jpg"/>
 * ```
 */
function updateSrc(this: ImageViewLike) {
  const src = srcForEl(this.model);
  if (src) this.el.setAttribute("src", src);
  else this.el.removeAttribute("src");
  this.updateClasses();
}

/**
 * Puts `src` back after the base class has wiped it.
 *
 * `ComponentView.updateAttributes` calls `__clearAttributes()`, which removes
 * *every* attribute from the element, then re-applies `model.getAttributes()` —
 * which, by the invariant above, no longer contains `src`. Without this the
 * image blanks out the moment any other attribute changes (renaming the Id, say).
 *
 * Registered through `extendFnView`, so the base implementation runs first and
 * this only re-asserts.
 */
function updateAttributes(this: ImageViewLike) {
  const src = srcForEl(this.model);
  if (src) this.el.setAttribute("src", src);
  else this.el.removeAttribute("src");
}

/**
 * Adds the traits that host the "bind to a content field" affordance:
 * `content` on text and `src` on image. `TraitPropertyField` renders the bind
 * button for any trait flagged `canRef`.
 *
 * `changeProp: true` is load-bearing. Without it, `Trait.setTargetValue` writes
 * through `component.addAttributes()`, so typing into these fields would emit a
 * literal `content="…"` HTML attribute on a heading, and an `src` attribute that
 * the image component's own `src` prop then shadows in output.
 *
 * `bindOnly` marks a trait whose value cannot meaningfully be typed: a text
 * component renders its children, not its `content` prop, so `content` is only
 * observable once a binding has cleared those children. Text is still edited by
 * double-clicking on the canvas.
 */
const GjsDataSourcePlugin = (editor: Editor) => {
  const textType = editor.Components.getType("text");

  editor.Components.addType("text", {
    model: {
      defaults: {
        traits: [
          ...(textType?.model.prototype.defaults.traits || []),
          {
            type: "text",
            name: "content",
            label: "Text",
            changeProp: true,
            canRef: true,
            bindOnly: true,
          },
        ],
      },
    },
  });

  const imageType = editor.Components.getType("image");
  // Captured before `addType` reassigns `compType.view`, so it still points at
  // the stock implementation.
  const baseOnActive = imageType?.view?.prototype?.onActive as
    | ((ev: unknown) => void)
    | undefined;

  editor.Components.addType("image", {
    model: {
      defaults: {
        traits: [
          ...(imageType?.model.prototype.defaults.traits || []),
          {
            type: "text",
            name: "src",
            label: "Source",
            changeProp: true,
            canRef: true,
            // The picker button beside the bind button. Both answer "where does
            // this picture come from", and offering only one of them in the
            // panel is what left the asset library reachable exclusively by a
            // canvas double-click nobody discovers.
            canPickAsset: true,
          },
        ],
      },
    },
    view: {
      updateSrc,
      updateAttributes,
      /**
       * Double-click opens the asset manager, and picking a file does
       * `model.set({ src: '<path>' })` — a plain string on a key that holds a
       * resolver, which is exactly the write that destroys the binding. Refuse
       * it for a bound image: the picture comes from the field, so replacing it
       * with a static file could only break the binding. Unbound images are
       * untouched.
       */
      onActive(this: ImageViewLike, ev: unknown) {
        if (hasBoundSrc(this.model)) return;
        baseOnActive?.call(this, ev);
      },
    },
    // `updateSrc` and `onActive` replace; `updateAttributes` composes, so the
    // base class still clears and re-applies before we re-assert `src`.
    extendFnView: ["updateAttributes"],
  } as never);

  /**
   * The same treatment for a self-hosted `video`, which is how audio and video
   * are both modelled (`plugins/VideoEmbed/media-vocabulary.ts`).
   *
   * Binding already worked at the *model* layer — `applyImageBinding` writes the
   * prop and nothing about it is image-specific, and `ComponentVideo` inherits
   * `ComponentImage.getAttrToHTML`, so a bound video publishes its resolved
   * `src` exactly as a bound image does. It was the **canvas** that was wrong:
   * `ComponentVideoView.updateSrc` assigns `videoEl.src = model.get('src')`
   * directly, so a bound node showed the resolver object stringified to
   * `[object Object]`.
   *
   * Writing the element rather than the model is the same invariant the image
   * override exists for: a media model never carries a resolved `src`
   * attribute, so the constructor's `attributes.src` → prop copy can never
   * overwrite a resolver on the next load.
   */
  editor.Components.addType("video", {
    view: {
      updateSrc(this: MediaViewLike) {
        const src = srcForEl(this.model);
        // The inner element core creates for `so`; absent for an embed, whose
        // URL is built by `PluginVideoEmbed` and is not a binding target.
        if (this.videoEl) this.videoEl.src = src;
        if (src) this.el.setAttribute("src", src);
        else this.el.removeAttribute("src");
        this.updateClasses();
      },
      updateAttributes(this: MediaViewLike) {
        const src = srcForEl(this.model);
        if (src) this.el.setAttribute("src", src);
        else this.el.removeAttribute("src");
      },
    },
    extendFnView: ["updateAttributes"],
  } as never);
};

export default GjsDataSourcePlugin;
