# Authentication — how it works & best practices

_Last updated: 2026-08-04. Covers `apps/web` (Refine 5) + `apps/api` (Payload CMS)._

## The model

Auth is **cookie-first**. Payload issues an **HttpOnly `payload-token` cookie** on login; the
browser sends it automatically (`credentials: "include"`) on every `/api/*` call, which
`apps/web/proxy.ts` rewrites to the backend. **The JWT is never stored in JS-readable storage.**

The client keeps only a **non-sensitive expiry timestamp** (`undangon-token-expire` in
`localStorage`) to schedule proactive refreshes — see
[`auth-storage.ts`](../../apps/web/components/providers/auth-storage.ts).

| Surface | Auth mechanism |
| --- | --- |
| Browser → panel/editor | `payload-token` cookie (Refine `authProvider` + `dataProvider`) |
| SSR of protected pages (editor) | the **user's** JWT, forwarded from the cookie (`authedServerClient`) |
| SSR of public pages (`/i`, `/t`) | Payload **API key** (`createClient` → `settings.privateApiKey`) |

## The smooth-session flow (what we fixed)

1. **Proactive refresh** — [`session-keeper.tsx`](../../apps/web/components/pages/panel/session-keeper.tsx)
   re-checks shortly before expiry and whenever the user refocuses the tab, so an **active session
   never lapses**. Refresh logic is in the `authProvider.check`
   ([`auth-provider.ts`](../../apps/web/components/providers/auth-provider.ts)) and
   [`session-actions.ts`](../../apps/web/components/providers/session-actions.ts) (`refreshSession`,
   deduped so concurrent calls share one request).
2. **Mid-session expiry (401)** — `authProvider.onError` flags the session `expired` in a small
   external store ([`session-store.ts`](../../apps/web/components/providers/session-store.ts))
   instead of hard-redirecting.
3. **In-place re-login** — when `expired`, `AuthRouteLayout` renders
   [`relogin-dialog.tsx`](../../apps/web/components/pages/panel/relogin-dialog.tsx) **over** the
   current page (no navigation), so unsaved editor work survives. On success it re-verifies auth and
   invalidates cached queries. The last-known user is retained so the page never unmounts during the
   blip.
4. **Server guards** — protected routes redirect to `/login?to=<path>` when the cookie is
   missing/expired: admin via `requireAuth` in `(panel)/layout.tsx`, editor via `authedServerClient`
   in `editor-page.tsx` (both in [`server-auth.ts`](../../apps/web/components/providers/server-auth.ts)).

**Key constraint:** Payload's `refreshToken` only works while the token is *still valid*. So "auto
re-login" = refresh-before-expiry. Once fully expired (e.g. laptop asleep > `tokenExpiration`), the
only path is the re-login dialog.

## Configuration knobs

- **Token lifetime & cookie** — `apps/api/src/collections/Users.ts` → `auth.tokenExpiration`
  (currently **2h**) and `auth.cookies` (`sameSite: "Lax"`, `secure` in prod). The client refresh
  skew is `REFRESH_SKEW_SECONDS` in `auth-provider.ts` / `session-keeper.tsx`.
- **Cross-site deploy** — if `web` and `api` are served from different sites (not proxied same-origin
  like today), set `cookies.sameSite: "None"`, ensure HTTPS, and set `cookies.domain`.

---

## Best-practice recommendations (prioritized)

### Do soon
1. **Verify tokens where it matters.** `decodeJWTUnsafe` does **not** check the signature — fine as a
   cheap UX gate, but never treat it as authorization. Real enforcement must stay server-side in
   Payload access control (it is). Don't add trust to the unsigned decode.
2. **Lock down CORS/CSRF.** `apps/api/src/payload.config.ts` has `cors: '*'` and no `csrf` list.
   Restrict both to your known web origin(s). With cookie auth, CSRF protection matters.
3. **Scope the service API key.** `SERVER_API_KEY` / `settings.privateApiKey` bypass per-user access
   control. Now that the editor SSR runs as the user, the API key is only used by **public** pages —
   keep it that way, and ensure the key's owner has the *minimum* role needed to read published
   content (not `system-admin`).
4. **Secrets hygiene.** `apps/web/.env` currently commits a real `SERVER_API_KEY`. Rotate it and keep
   real secrets out of the repo (use `.env.local` / deployment secrets; commit only `.env.example`).

### Worth doing
5. **Finish the stubs.** `forgotPassword`/`updatePassword` now return an honest "not available"
   error. Wire Payload's `forgot-password`/`reset-password` endpoints when you build that flow.
6. **RBAC in the UI.** `getPermissions` now returns real `roles`. Use Refine's `useCan` / an
   `accessControlProvider` to hide actions the user can't perform (defense-in-depth on top of
   server access control).
7. **Single sign-out across tabs.** Broadcast logout/expiry via a `BroadcastChannel` or a
   `storage` event so logging out in one tab closes the others.
8. **OAuth.** Google/GitHub buttons are placeholders (they now error clearly). Implement via Payload
   OAuth/social plugins when needed.

### Nice to have
9. **Idle timeout.** If you want security-driven auto-logout on inactivity (distinct from token
   expiry), add an idle timer that calls `logout` after N minutes of no interaction.
10. **Refresh-token rotation / shorter access tokens.** For higher security, pair a short access
    token with a rotating refresh token. Payload's single-token model is simpler; only adopt this if
    your threat model needs it.
11. **Observability.** Log auth failures (401 rate, refresh failures) so you can spot expiry storms
    or misconfigured cookies in production.
