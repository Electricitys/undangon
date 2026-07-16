import html2canvas from "html2canvas-pro";

export async function htmlToBase64(
  dom: HTMLElement,
  options?: {
    filename?: string;
    mime?: string;
    quality?: number;
  },
): Promise<string> {
  const { mime = "image/png", quality } = options || {};

  const canvas = await html2canvas(dom, {
    useCORS: true,
    allowTaint: true,
    logging: true,
  });
  return canvas.toDataURL(mime, quality);
}
