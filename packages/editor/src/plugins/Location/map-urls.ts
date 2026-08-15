/**
 * The two Google Maps URLs a location section needs, composed in one place.
 *
 * Pure and exported so the encoding is unit-testable — which matters, because the
 * reason this block does not use GrapesJS's core `map` type is that
 * `ComponentMap.getMapUrl` **does not encode the address at all**. An Indonesian venue
 * line containing `&` ("Jl. Merdeka & Sudirman") or `#` ("Ruko #12") silently corrupts
 * its own query string there.
 *
 * A serialized `script` cannot import, so the block carries inlined copies. These are
 * the tested originals.
 */

const DEFAULT_ZOOM = 16;

/** Google's own single-letter map types, as `t=` wants them. */
export type MapType = "q" | "w";

/**
 * The `<iframe src>` for an embedded map.
 *
 * `output=embed` is the undocumented-but-stable parameter that makes the classic maps
 * URL render without Google's own chrome, and it needs no API key — which is the whole
 * reason it is used instead of Maps Embed API, which does.
 */
export const mapEmbedUrl = (
  address: string,
  zoom: number = DEFAULT_ZOOM,
  mapType: string = "q",
): string => {
  const query = address.trim();
  if (!query) return "";

  const level = Number.isFinite(zoom) && zoom > 0 ? Math.round(zoom) : DEFAULT_ZOOM;
  return (
    "https://maps.google.com/maps?q=" +
    encodeURIComponent(query) +
    "&z=" +
    level +
    "&t=" +
    (mapType === "w" ? "w" : "q") +
    "&output=embed"
  );
};

/**
 * The "get me there" link.
 *
 * A designer-supplied `mapsUrl` wins, because a `maps.app.goo.gl` short link resolves
 * to a specific *place* — with its reviews, photos and opening hours — which is a
 * better destination than a text search, and a venue's own share link is usually that.
 * It governs the **link only**: a short link cannot be iframed, so the embed always
 * uses the address query.
 */
export const directionsUrl = (address: string, mapsUrl?: string): string => {
  const explicit = (mapsUrl || "").trim();
  if (explicit) return explicit;

  const query = address.trim();
  if (!query) return "";
  return (
    "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(query)
  );
};
