# CineStream Backend

The backend-for-frontend of CineStream: a small TypeScript service on Vercel that turns TMDB movie and TV data into server-driven UI (SDUI) JSON.

CineStream is a server-driven UI (SDUI) movie app. The backend turns TMDB data into screen JSON, and the
Android app renders it natively with [Blueprint](https://github.com/AmmarAlGhifary/blueprint).

## Links

| | |
|---|---|
| Backend | [cinestream-sdui-backend](https://github.com/AmmarAlGhifary/cinestream-sdui-backend) · https://sdui-backend.vercel.app |
| Android app | [cinestream-sdui](https://github.com/AmmarAlGhifary/cinestream-sdui) |
| UI library | [Blueprint](https://github.com/AmmarAlGhifary/blueprint) |
| Data | [TMDB](https://www.themoviedb.org/) |

## How it fits together

```
TMDB ──> Backend (Vercel, TypeScript) ──SDUI JSON──> Android app (Kotlin, Compose + Blueprint)
```

The app asks the backend for a screen (home, search, a list, detail, account). The backend fetches TMDB,
builds the screen and returns JSON. The app draws whatever the JSON describes, so most UI changes ship from
the backend without an app update.

**Screen format.** Screens are stock Blueprint 0.7 components, sent when the app asks with `X-SDUI-Schema: 2`
and `X-Blueprint-Version` 0.7.0 or newer. Any other request to a screen route gets one "Update required"
screen in the retired first format. Screen responses send `Vary` on both headers and echo the format served
in `X-SDUI-Schema`.

| Route | Purpose |
|---|---|
| `GET /`, `GET /api/index` | Status page and health check |
| `GET /api/home` | Home screen |
| `GET /api/movie_detail_screen` | Movie or TV detail (`movie_id`, `tv_<id>` for a show) |
| `GET /api/movie_list_screen` | List (`list_type`: `trending`, `upcoming`, or `similar` with `movie_id`) |
| `GET /api/search` | Search (`query`) |
| `GET /api/account_screen` | Profile and favorites (Bearer) |
| `GET /api/v1/playback/:mediaId` | Playback session (`network`, `lang`) |
| `POST /api/auth/request_token` | Start a sign-in |
| `POST /api/auth/session` | Finish a sign-in (`request_token`, `sign_in_secret`) |
| `DELETE /api/auth/session` | Sign out (Bearer) |
| `POST /api/favorite` | Set a favorite (Bearer; `movie_id`, `favorite`) |

**Sign-in:** get a request token, open its `approve_url`, then exchange the token and `sign_in_secret` for a `session_id`, sent as `Authorization: Bearer <session_id>`.

**Errors:** one JSON format with stable codes, see [docs/errors.md](docs/errors.md).

## Requirements

Node 24 and npm, plus the [Vercel CLI](https://vercel.com/docs/cli) to run locally.

## Run locally

```bash
npm ci
vercel env pull .env   # needs a linked Vercel project; or write .env yourself
npm start              # http://localhost:3000 (Android emulator: http://10.0.2.2:3000/)
```

Variables: `TMDB_API_KEY` (required) and `AUTH_SIGNING_SECRET` (for sign-in); optional `AUTH_REDIRECT_URL` and `MAINTENANCE_MODE`. Use `.env`, not `.env.local`, and never commit it.

## Tests

```bash
npm run typecheck
npm test               # no network or API key needed; CI runs both on pull requests
```

## Project layout

| Folder | Contents |
|---|---|
| `api/` | One thin handler per endpoint; Vercel deploys every file here as a function |
| `src/usecases` | The steps behind each endpoint |
| `src/data/tmdb` | TMDB client, repositories and response types |
| `src/screens` | Pure functions that build screens (`v2/` for Blueprint, plus the update screen) |
| `src/sdui` | Blueprint component types and builders, the JSON contract |
| `src/playback` | Playback types, stream registry, validation and policy |
| `src/http`, `src/errors` | Request checks, logging and error responses |
| `src/config`, `src/logging` | Settings and a logger that redacts credentials |
| `public/` | Status page |

## Releases

Work goes to `develop` through pull requests; `main` is production and deploys on every merge.
Version history is in [CHANGELOG.md](CHANGELOG.md).
