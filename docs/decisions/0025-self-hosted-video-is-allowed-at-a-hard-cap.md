# 0025 — Self-hosted video is allowed, at a hard 10 MB cap

- **Status:** Accepted
- **Date:** 2026-08-19
- **Supersedes:** the *"Self-hosted video — deliberately not built"* section of
  [`docs/ROADMAP.md`](../ROADMAP.md), which is removed by this ADR. Two of that section's four
  objections still stand and are restated below as consequences rather than dropped.

## Context

Video was refused, and the refusal was argued from a request: *"compress video to WebM before upload,
cap it at 100 MB"*. Four objections were recorded, and at 100 MB every one of them held:

1. **Plan economics.** The Free tier is `storageMb: 50`, advertised as *"50 MB penyimpanan aset"* —
   one file would have been twice the entire allowance.
2. **No CDN and no object storage.** Media is local disk on the API container (`staticDir: 'media'`),
   so every guest streams the whole file from that one box. 100 guests × 100 MB is 10 GB of egress
   for one invitation.
3. **Client-side transcoding does not work on the target devices.** `ffmpeg.wasm` is a 25–30 MB
   download whose threaded build needs `SharedArrayBuffer`, which needs `COOP`/`COEP` headers, which
   would break every cross-origin subresource including `apps/font-source`.
4. **A server-side transcode has nowhere to run** — no queue, no scheduler, no worker.

The request that reopened it is a different request. Not "let me upload a film": *let a block point
at a short clip the way it already points at a photograph*. The editor grew one self-hosted media
component for audio and video together (`plugins/VideoEmbed/media-vocabulary.ts`), and audio was
already accepted at 8 MB — so the collection was already serving files of this shape from this disk,
and only the mime type stood in the way.

At that size the objections separate cleanly. Two are about **bytes** and shrink with the number.
Two are about **transcoding**, and transcoding is only needed because the file was assumed to be
huge.

## Decision

**`video/*` is an accepted upload, capped at 10 MB per file, with no transcode.**

- The cap is `VIDEO_MAX_BYTES` in `apps/api/src/collections/Media/kinds.ts`, declared beside the
  `video` kind because they are one decision: *this kind exists because there is a cap.*
- It is enforced in `enforceVideoSizeLimit`, a `beforeOperation` hook — the same seam
  `normalizeLottieUpload` uses, and the last point at which `req.file` exists before
  `generateFileData` has written anything to disk.
- It is **not** `upload.filesizeLimit`, which is one number for a collection that is mostly
  photographs: low enough for video would reject a phone photo, high enough for photos would admit a
  200 MB clip.
- The browser checks the same number in `use-asset-library.tsx` so the user is told before spending
  the upload. That is a courtesy, not the control — this collection is reachable with an API key that
  never loads that file.
- **No transcoding, client or server.** Objections 3 and 4 are not solved, they are *avoided*: a
  10 MB file is uploaded as it is. What a designer wants at this size is a loop behind a cover, and
  telling them to compress it first is a sentence, not a build.

Why 10 MB and not 8, matching audio: audio is a whole song and video is a few seconds, and the two
land in the same place. The round number is also the one the error message has to say out loud.

## Consequences

- **Objection 2 is reduced, not answered.** There is still no CDN and no object storage. 100 guests ×
  10 MB is 1 GB of egress from the API container per invitation, and a page with a background loop is
  a page whose bandwidth is dominated by it. The cap is what keeps that survivable; it does not make
  it free. → [`../RISKS.md`](../RISKS.md#video-egress-from-local-disk)
- **Objection 1 is reduced, not answered.** One clip is a fifth of the Free tier rather than twice it
  — but the storage limits were sized for images, and `enforceStorageQuota` now meters files an order
  of magnitude larger than the ones the numbers were chosen against. That interacts with the existing
  under-counting risk (`storage-understates-disk`) and neither number has been revisited.
  → [`../RISKS.md`](../RISKS.md#storage-limits-were-sized-for-images)
- **Nothing compresses or re-encodes a video**, so no metadata is stripped from one. Images go through
  sharp specifically to drop EXIF (`Media/index.ts` documents this as a control, not a side effect).
  A video keeps whatever its container carries, including creation time and, on some phones, location.
  → [`../RISKS.md`](../RISKS.md#video-keeps-its-metadata)
- **Adding the kind required a migration** — `media.kind` is a real Postgres enum
  (`20260819_150825_media_video_kind`).
- **Every asset picker now narrows by kind.** It had to: an unnarrowed image picker would offer a
  `.mp4` to the CSS background-image field, which is the failure `to-gjs-asset.ts` had been carrying a
  warning about for as long as video was hypothetical.
- **Embedded video is unaffected and remains the right answer for anything longer.** A wedding film
  belongs on YouTube or Vimeo, which is what the `video` component's other three providers are for.
