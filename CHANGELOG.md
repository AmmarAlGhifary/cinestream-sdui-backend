# Changelog

All notable changes to the CineStream SDUI backend are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/). The version number lives in `package.json` (`version`).

A breaking change to the SDUI JSON contract (a removed or renamed component `type` or field, or a new
body root type the Android client does not support yet) is a major version.

## [Unreleased]

## [2.0.0] - 2026-12-11

### Removed

- **Breaking:** the v1 SDUI screen format. Every screen route serves Blueprint v2 only, to clients that send
  `X-SDUI-Schema: 2` or higher with `X-Blueprint-Version: 0.7.0` or newer (CineStream 2.2.0 and later).
- The v1 `play_video` action. v2 never had a play action; the player will need a new v2 custom action.

### Added

- An "Update required" screen in the v1 format, served with HTTP 200 by every screen route to any other
  client (CineStream 2.1.0 and older). It needs no TMDB call, sign-in or parameters.

### Changed

- `POST /api/favorite` answers non-v2 clients with `{movie_id, is_favorite}` only, without an `icon_button`.
- `axios` 1.22.0 and TypeScript 7.0.2.

## [1.9.0] - 2026-12-11

### Added

- The status page at `/` is now a small health dashboard: an Operational, Maintenance or Unavailable status
  pill, version, environment, response time and region, a response-time trend for the visit and the last
  check time. It refreshes every 45 seconds while the tab is visible and still reads only `/api/index`.
- Weekly Dependabot updates for npm and GitHub Actions, opened against `develop`.

### Changed

- `/api/index` reports the version from `package.json`, so a release only bumps `package.json`.

### Security

- `@vercel/node` 5.10.2 to 39.0.1 and patched transitive dev dependencies (`undici` 6.29, `@vercel/nft`
  1.11.22, `minimatch` 11.0.12), clearing most Dependabot alerts. All of them were in development
  dependencies only; no runtime dependency changed.

## [1.8.2] - 2026-12-10

### Fixed

- Blueprint v2 top bars now match v1 on every screen: the `@background` container and a bold title. The
  account screen's "Favorite movies" and "Favorite TV shows" headers use the same bold section header style
  as home. v1 responses are unchanged.

## [1.8.1] - 2026-12-10

### Fixed

- Blueprint v2 home and detail now match the v1 typography on the phone: a bold top bar title, a larger bold
  hero title and section headers (centred with their "See All" button), "See All" in the secondary colour, a
  readable "View Details" label, and semibold carousel card titles. v1 responses are unchanged.

## [1.8.0] - 2026-12-10

### Added

- Blueprint v2 screens. A client that sends `X-SDUI-Schema: 2` and `X-Blueprint-Version` 0.7.0 or newer
  (numeric semver compare) gets every screen as a [Blueprint](https://github.com/AmmarAlGhifary/blueprint)
  0.7.0 payload built only from stock components: search, the movie, TV and similar lists, account, movie and
  TV detail, and home. Every other request, including all released apps, gets the existing format unchanged.
- In v2, the favorite heart is an `icon_button` with id `favorite_<movie_id>` and an `api_call` to
  `api/favorite`. For a v2 client, `POST /api/favorite` also returns `patch: [{id, node}]`, which replaces
  the heart in place.
- Every v2 payload is validated in tests against the schema published with Blueprint v0.7.0.

### Changed

- Every screen route and `POST /api/favorite` now send `Vary: X-SDUI-Schema, X-Blueprint-Version` and
  echo the format served in the response header `X-SDUI-Schema` (`1` or `2`). The v1 bodies are unchanged.

## [1.7.0] - 2026-12-02

### Added

- A TV detail screen, with no client change. A TV show is addressed as `movie_id` `tv_<id>` (for example
  `tv_1399`), which released clients pass along unchanged: `GET /api/movie_detail_screen?movie_id=tv_1399`
  returns the movie detail layout with the show's rating, first air date and season count, the overview, a
  "Similar Shows" row with "See All" (left out when there are none), and the favorite heart and share button.
- `GET /api/movie_list_screen?list_type=similar&movie_id=tv_<id>` returns the similar shows as a list.
- `POST /api/favorite` accepts `movie_id` `tv_<id>` to favorite or unfavorite a show, and the TV detail
  screen's heart shows whether the signed-in user saved it, with the same session handling as for movies.
- The error code `TV_NOT_FOUND` (404), the show counterpart of `MOVIE_NOT_FOUND`.

### Changed

- TV show cards on the home screen (`tv_carousel`) and the account screen (`favorite_tv_carousel`) now have
  the `movie_id` `tv_<id>` and a navigation action that opens the TV detail screen. They had the plain id and
  no action. Cards on the home, similar and list screens never have a null poster: shows without one are skipped.
- A malformed entry in a show's similar results (for example one without a name) is skipped with a warning
  instead of failing the TV detail screen or the Similar Shows list.

## [1.6.0] - 2026-12-02

### Added

- The home screen has a "Latest TV Shows" row after "Coming Soon": a section header with no "See All" and a
  `tv_carousel` of up to 10 shows that are on the air, from TMDB. Shows without a poster are skipped, the
  cards have no action (there is no TV detail screen), and the row is left out when there are no shows.
  The row is optional: if the TV request fails or a show is unusable, the home screen is still returned
  without it (or without that show), and a warning is logged.

### Changed

- The home screen asks TMDB for trending, upcoming and TV shows at the same time instead of one after the
  other. Errors for trending and upcoming are unchanged.

## [1.5.0] - 2026-12-01

### Added

- `GET /api/v1/playback/:mediaId` returns a playback session (`PlaybackSessionResponse`, `schemaVersion` 1)
  for the player: the stream and its fallback, a buffering and bitrate policy for `network` (`wifi` or
  `cellular`) and `lang` (`en` or `id`), skip-intro and credits markers, and telemetry settings. `mediaId` is
  a TMDB movie id, with or without the `tmdb_` prefix. The streams are public test streams chosen from the
  id. If TMDB fails, the title falls back to "CineStream Feature" and the poster to `null`; playback is never
  refused because of it.
- The error code `INVALID_MEDIA_ID` (400) for a malformed `mediaId`.
- QA test modes `broken_primary` and `bad_policy` on the playback endpoint. They are honoured outside
  production, or with the header `X-CineStream-Debug: true`.
- The `play_video_action` SDUI action model. No screen sends it yet.
- The status page shows the CineStream logo and has favicons and an Apple touch icon. Its
  Content-Security-Policy now allows images from the site itself.

### Fixed

- The `/api/index` endpoint list now includes `account_screen` and `playback`, and the status page lists
  the playback endpoint.

## [1.4.0] - 2026-11-30

### Added

- A status page at `/`: service status, version and maintenance mode read from `/api/index`, the
  endpoint list, and links to the documentation. It is sent with a Content-Security-Policy,
  `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.

### Changed

- `/` no longer returns the health check JSON; use `/api/index`, which is unchanged.

## [1.3.0] - 2026-11-30

### Added

- `GET /api/account_screen` (rewrite `/account_screen`): the signed-in user's profile and the first
  page of their favorite movies and TV shows. A rejected session returns `SESSION_EXPIRED` with
  `X-Session-Invalid: true`.
- On that screen only: the `profile_header` component, the app bar's `navigation_icon` (a `back`
  navigation action), a `null` `poster_url` for a missing poster, and TV cards without an `action`.

## [1.2.0] - 2026-11-27

### Added

- Sign-in with a TMDB account: `POST /api/auth/request_token`, `POST /api/auth/session` and
  `DELETE /api/auth/session`. The redirect after approval is `AUTH_REDIRECT_URL`
  (default `cinestream://auth/tmdb`).
- A `sign_in_secret`, issued with the request token and required to create the session, binds the
  session exchange to the client that started the sign-in. It needs the `AUTH_SIGNING_SECRET`
  environment variable.
- `POST /api/favorite` adds a movie to, or removes it from, the signed-in user's favorites.
- The detail screen shows the favorite state when sent `Authorization: Bearer <session_id>`, and adds
  `X-Session-Invalid: true` when the session is rejected. The favorite button's action body now has a
  `favorite` field.
- Error codes `SIGN_IN_REQUIRED`, `SESSION_EXPIRED` and `SIGN_IN_FAILED`.

### Changed

- Allowed methods are set per endpoint, and `Allow` lists them (`POST` for favorites and
  sign-in, `DELETE` for sign-out, `GET, HEAD` elsewhere).

### Security

- Session ids, request tokens, sign-in secrets and the `Authorization` header are redacted from
  all logs. The backend never stores a session.

## [1.1.0] - 2026-11-27

### Added

- Error codes with a user-readable `title` and `message`, a `retryable` flag and, when Vercel provides
  it, a `request_id`. Error responses are sent with `Cache-Control: no-store`, and with `Retry-After`
  where retrying later helps.
- 405 `METHOD_NOT_ALLOWED` (with `Allow: GET, HEAD`) for any other method.
- A JSON 404 `SCREEN_NOT_FOUND` for unknown paths.
- An 8 second timeout on TMDB requests.
- Maintenance mode: with `MAINTENANCE_MODE=true`, screen endpoints return 503 `MAINTENANCE` without
  calling TMDB. `/api/index` stays up and reports `maintenance`.
- Rewrites `/movie_list_screen` and `/search`.

### Changed

- **Error body shape:** every error is now `{"error": {"code", "title", "message", "retryable",
  "request_id"}}` instead of `{"error": "<text>"}`. Success responses are unchanged.
- Error statuses are specific: for example, a TMDB failure is 502 or 504 and an unknown movie 404
  (all were 500), and an empty home feed is 503.
- A search `query` that is repeated or longer than 200 characters returns 400.

### Security

- Repository files are no longer served as static files.

## [1.0.0] - 2026-11-27

First tagged release of the Backend-for-Frontend that turns TMDB data into SDUI screens for the
CineStream Android client.

### Added

- SDUI screen endpoints: `/api/home` (hero, trending and upcoming carousels), `/api/movie_detail_screen`,
  `/api/movie_list_screen` (`trending`, `upcoming`, `similar`), `/api/search`, and the `/api/index`
  health check.
- Characterization tests (vitest) that pin every endpoint's status and JSON output with snapshots, and
  a GitHub Actions `build` job (typecheck and tests on Node 24).

### Changed

- The code is split into layers: thin Vercel handlers in `api/`, plus `src/usecases`, `src/data/tmdb`,
  `src/screens`, `src/sdui`, `src/config`, `src/logging` and `src/http`. The JSON output is unchanged.
- The TMDB API key is read from the `TMDB_API_KEY` environment variable and is no longer in the code.
  Local development needs it in a gitignored `.env` file.
- `/api/logger` is no longer deployed as a function (it returned 500, now 404).

### Fixed

- `movie_id` is validated as a single positive integer before any TMDB call. An invalid value returns
  400 `Invalid movie_id parameter`, and the `similar` list without `movie_id` returns 400 instead of 500.
- npm audit: no vulnerabilities in runtime dependencies (axios 1.21.1). Three dev-only findings remain
  through `@vercel/node`.

[Unreleased]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v2.0.0...develop
[2.0.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v1.9.0...v2.0.0
[1.9.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v1.8.2...v1.9.0
[1.8.2]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.7.0
[1.6.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.6.0
[1.5.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.5.0
[1.4.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.4.0
[1.3.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.3.0
[1.2.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.2.0
[1.1.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.1.0
[1.0.0]: https://github.com/AmmarAlGhifary/cinestream-sdui-backend/releases/tag/v1.0.0
