"use client";

import { useEffect, useRef, useState } from "react";
import { SparklesIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";

/**
 * Plays an animation asset inside the library, over its own still.
 *
 * ## Why the poster is underneath rather than replaced
 *
 * Same reason as on a published page: the still is what there is to look at
 * before the player arrives, and if the player never arrives it is what there
 * still is. A grid tile that swapped one for the other would flash empty on
 * every scroll.
 *
 * ## Why it is `lottie_light` here too
 *
 * This is an admin surface, so bundle size is not the argument — the argument is
 * that the panel should never run a build with an expression evaluator over a
 * file somebody uploaded. `parseLottieUpload` strips expressions, and this is the
 * second lock on the same door. The full build belongs only in the separate
 * animation-editor surface, where the file being edited is the author's own.
 *
 * ## Why hover, not autoplay, in the grid
 *
 * A Library tab holds dozens of tiles. Every playing Lottie is SVG rewritten on
 * the main thread each frame, so a grid that autoplayed everything would be
 * unusable on the laptop an admin is actually curating from. The edit dialog
 * shows one asset and does autoplay it.
 */

type LottieAnimation = {
  destroy(): void;
  play(): void;
  stop(): void;
  addEventListener(event: string, fn: () => void): void;
};

export type LottiePreviewProps = {
  /** The normalised animation JSON — a `media` row's `url`. */
  src: string;
  /** The still captured at upload. Absent until (or unless) that succeeded. */
  poster?: string | null;
  alt: string;
  /** Loop continuously instead of playing only while hovered. */
  autoPlay?: boolean;
  className?: string;
};

export const LottiePreview = ({
  src,
  poster,
  alt,
  autoPlay = false,
  className,
}: LottiePreviewProps) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<LottieAnimation | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(autoPlay);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;

    void (async () => {
      const mount = mountRef.current;
      if (!mount || animRef.current) return;

      try {
        const { default: lottie } = await import("lottie-web/build/player/lottie_light");
        if (cancelled) return;

        const anim = lottie.loadAnimation({
          container: mount,
          renderer: "svg",
          loop: true,
          autoplay: true,
          path: src,
        }) as unknown as LottieAnimation;

        // Only reveal it once a frame exists, so the poster is never taken away
        // before there is something to take its place.
        anim.addEventListener("DOMLoaded", () => {
          if (!cancelled) setReady(true);
        });
        animRef.current = anim;
      } catch {
        // A failed player leaves the poster showing, which is a complete preview.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, src]);

  // Tear the player down when the pointer leaves, rather than pausing it: a grid
  // that accumulated one live SVG renderer per tile hovered would degrade over a
  // long curation session.
  useEffect(() => {
    if (active) return;
    animRef.current?.destroy();
    animRef.current = null;
    setReady(false);
  }, [active]);

  useEffect(
    () => () => {
      animRef.current?.destroy();
      animRef.current = null;
    },
    [],
  );

  return (
    <div
      className={cn("relative size-full", className)}
      onPointerEnter={autoPlay ? undefined : () => setActive(true)}
      onPointerLeave={autoPlay ? undefined : () => setActive(false)}
    >
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={cn(
            "size-full object-contain pointer-events-none transition-opacity",
            ready && "opacity-0",
          )}
          style={{ backgroundImage: "var(--srg-bg-checker)" }}
          src={poster}
          alt={alt}
          loading="lazy"
        />
      ) : (
        <div className="size-full flex items-center justify-center text-muted-foreground">
          <SparklesIcon className="size-6" />
        </div>
      )}
      <div ref={mountRef} className="absolute inset-0 pointer-events-none" />
    </div>
  );
};
