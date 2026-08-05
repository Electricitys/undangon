# Authentication — how it works & best practices

_Last updated: 2026-08-05. Covers `apps/web` (Refine 5) + `apps/api` (Payload CMS)._

## The model

There are exactly **three** ways a request is authenticated, chosen by *who is asking*:

| Surface | Credential | Why |
| --- | --- | --- |
| Browser → panel / editor | **HttpOnly `payload-token` cookie** | Session auth; the JWT is never readable by JS |
| SSR of protected pages (editor, panel) | **The user's own JWT**, read from that cookie | SSR honours per-user access control |
| Public pages (`/i/[slug]`, `/t/[slug]`) | **None** | They serve published content to anonymous visitors |

The browser **never talks to the API cross-origin**. It calls the web app's own `/api/*`, which
`apps/web/proxy.ts` rewrites server-side to the backend. That keeps the auth cookie first-party
(so `SameSite=Lax` works) and means the API's CORS allowlist can stay tight.

Server-side code calls the API **directly** via the server-only `SERVER_URL`, rather than looping
back through the public proxy.

### Public pages need no credentials

`GET /api/invitations/public/:slug` and `GET /api/templates/public/:slug`
([`utils/public-doc-handler.ts`](../../apps/api/src/utils/public-doc-handler.ts)) serve a **single
published document by slug**, with:

- no authentication,
- a **whitelisted** response (`id`, `title`, `description`, `slug`, `data`, `updatedAt`) — never
  `owner`, `team`, `meta` or asset wiring,
- **404 for unpublished or unknown** slugs alike, so the endpoint is not an existence oracle,
- **no list form**, so it cannot be used to enumerate other people's invitations.

Publication is `data.state === 'production'` for invitations and `visibility !== 'private'` for
templates.

> This replaced a service API key that the web app used for public rendering. That key's user had
> `roles: ['admin']`, so a leaked env var or an SSRF gave an attacker the entire API.

**Preview pages are not public.** `/i/[slug]/preview` and `/t/[slug]/preview` can show unpublished
work, so they render **as the signed-in user** (team-scoped) and are `noindex`. Previously they used
the shared service key, which let anyone view anyone else's drafts by guessing a slug.

### Session lifecycle

1. **Proactive refresh** — [`session-keeper.tsx`](../../apps/web/components/pages/panel/session-keeper.tsx)
   re-checks shortly before expiry and whenever the tab regains focus, so an *active* session never
   lapses. Refresh is deduped in [`session-actions.ts`](../../apps/web/components/providers/session-actions.ts).
2. **Mid-session expiry (401)** — `authProvider.onError` flags the session `expired` in
   [`session-store.ts`](../../apps/web/components/providers/session-store.ts) instead of redirecting.
3. **In-place re-login** — [`relogin-dialog.tsx`](../../apps/web/components/pages/panel/relogin-dialog.tsx)
   renders *over* the current page, so unsaved editor work survives.
4. **Server guards** — [`server-auth.ts`](../../apps/web/components/providers/server-auth.ts):
   `requireAuth` redirects to `/login?to=…`; `authedServerClient` fetches as the user;
   `optionalAuthedServerClient` returns null instead of redirecting (used where a redirect is
   inappropriate, e.g. metadata).

The client persists **only a non-sensitive expiry timestamp** (`undangon-token-expire`) to schedule
refreshes — never the JWT.

## Configuration

- **Token lifetime & cookie** — `apps/api/src/collections/Users.ts` → `auth.tokenExpiration` (2h)
  and `auth.cookies` (`sameSite: 'Lax'`, `secure` in prod). Client refresh skew lives in
  `auth-provider.ts` / `session-keeper.tsx`.
- **CORS + CSRF** — `ALLOWED_ORIGINS` (comma-separated) drives both `cors.origins` and `csrf` in
  `payload.config.ts`. Dev falls back to localhost origins; **production returns an empty list
  unless you set it**. `cors: '*'` would be unsafe with cookie auth — any site could call the API
  with the user's session attached.
- **`serverURL` is deliberately unset** — setting it makes Payload emit absolute upload URLs, and the
  web app builds its own (`${origin}${thumbnailURL}`), which would double the host.
- **Cross-site deploy** — if web and api are served from different sites (not proxied same-origin
  like today), set `cookies.sameSite: 'None'`, ensure HTTPS, and set `cookies.domain`.
- **`SERVER_API_KEY`** — not needed by anything today. Public pages use the credential-free
  `/public/:slug` endpoints and every other server call passes a user JWT, so leave it unset; the
  code throws a clear error if new code ever asks for service-key auth.
- **No service account is seeded.** The seed creates only the `admin` user. It used to also create a
  `public` user with `roles: ['admin']` plus a "Public Access" API key — an admin-privileged
  credential that nothing needs any more.
- **Docker binds the API and database to loopback** (`127.0.0.1:3001`, `127.0.0.1:5432`). The web
  service reaches the API over the internal Docker network; the published port exists only so you can
  open `localhost:3001/admin`.

## Access control

- `settings-global` is **admin-only** for both read and update, and `privateApiKey` carries an extra
  field-level read guard. It used to be `read: () => true` — an anonymous
  `GET /api/globals/settings-global` returned the private key, and since the API is reachable on its
  own port the web proxy never shielded it. `update` was also undefined, so *any* signed-in user
  could rewrite the keys.
- Content is **membership-scoped** by team ([`utils/content-access.ts`](../../apps/api/src/utils/content-access.ts)),
  with the `visibility: public` read exception for templates. The custom editor-save endpoints
  enforce the same rule imperatively — collection access does not apply to custom endpoints.
- `decodeJWTUnsafe` does **not** verify signatures. It is a cheap UX gate only; real enforcement is
  Payload access control. Never add trust to it.

---

## Remaining recommendations

### Do soon
1. **Rotate the on-disk secrets.** `apps/web/.env` and `apps/api/.env.local` are untracked
   (correctly), but the values have been in terminals and logs. Rotate `SERVER_API_KEY` and
   `PAYLOAD_SECRET`, and keep real values out of the repo.
2. **Set `ALLOWED_ORIGINS` in every deployed environment.** It is empty by default in production,
   which blocks cross-origin credentialed calls — correct, but be deliberate about it.

### Worth doing
3. **Finish the auth stubs.** `forgotPassword` / `updatePassword` return an honest "not available"
   error; wire Payload's `forgot-password` / `reset-password` when you build that flow.
4. **RBAC in the UI.** `getPermissions` returns real roles — use Refine's `useCan` /
   `accessControlProvider` to hide actions the user can't perform (defence in depth).
5. **Single sign-out across tabs** via `BroadcastChannel` or a `storage` event.
6. **OAuth.** The Google/GitHub buttons error clearly today; implement via a Payload social plugin.

### Nice to have
7. **Idle timeout** — auto-logout after N minutes of inactivity, distinct from token expiry.
8. **Observability** — log 401 rates and refresh failures to spot expiry storms or bad cookie config.
