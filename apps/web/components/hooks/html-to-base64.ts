import html2canvas from "html2canvas-pro";

export async function htmlToBase64(
  dom: HTMLElement,
  options?: {
    mime?: string;
    quality?: number;
    /**
     * Runs against html2canvas's detached copy of the tree, before it is
     * rasterised. The place to strip anything that is editor chrome rather than
     * design — see the block snapshot in `save-block-dialog.tsx`.
     */
    onclone?: (document: Document, element: HTMLElement) => void;
  },
): Promise<string> {
  const { mime = "image/png", quality, onclone } = options || {};

  const canvas = await html2canvas(dom, {
    useCORS: true,
    allowTaint: true,
    onclone,
  });
  return canvas.toDataURL(mime, quality);
}
