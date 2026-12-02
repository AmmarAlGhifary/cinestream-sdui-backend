# CineStream SDUI Backend

A small TypeScript backend-for-frontend on Vercel. It turns movie data from TMDB into server-driven UI (SDUI) JSON, which the [CineStream Android app](https://github.com/AmmarAlGhifary/cinestream-sdui) renders. Production runs at <https://sdui-backend.vercel.app/>.

## Endpoints

| Method | Path                       | Purpose                                                                        |
| :----- | :------------------------- | :----------------------------------------------------------------------------- |
| GET    | `/`                        | Status page                                                                    |
| GET    | `/api/index`               | Health check JSON                                                              |
| GET    | `/api/home`                | Home screen: featured, trending and upcoming movies                            |
| GET    | `/api/movie_detail_screen` | One movie and similar ones (`movie_id`, or `tv_<id>` for a show; Bearer optional) |
| GET    | `/api/movie_list_screen`   | Movie list (`list_type`: `trending`, `upcoming`, or `similar` with `movie_id`, which may be `tv_<id>`) |
| GET    | `/api/search`              | Search results (`query`)                                                       |
| GET    | `/api/account_screen`      | Profile and favorites (Bearer)                                                 |
| GET    | `/api/v1/playback/:mediaId` | Playback session for the player (`network`, `lang`)                            |
| POST   | `/api/auth/request_token`  | Start a sign-in                                                                |
| POST   | `/api/auth/session`        | Finish a sign-in (body: `request_token`, `sign_in_secret`)                     |
| DELETE | `/api/auth/session`        | Sign out (Bearer)                                                              |
| POST   | `/api/favorite`            | Set a favorite (Bearer; body: `movie_id`, `favorite`)                          |

The screens are also served without the `/api` prefix, for example `/home`. "Bearer" means the header `Authorization: Bearer <session_id>`.

## Sign-in

1. Call `POST /api/auth/request_token`, then open the returned `approve_url` in a browser.
2. The user approves, and TMDB redirects back to the app (`AUTH_REDIRECT_URL`).
3. Call `POST /api/auth/session` with the `request_token` and its `sign_in_secret` to get a `session_id`.
4. Send that `session_id` as the Bearer token on later requests.

`sign_in_secret` binds the session exchange to the client that started the sign-in, so another app that catches the redirect can't finish it here.

## Errors

Error responses share one JSON format with stable codes: see [docs/errors.md](docs/errors.md).

## Run locally

You need Node 24 and the [Vercel CLI](https://vercel.com/docs/cli).

```bash
npm ci
vercel env pull .env   # needs a linked Vercel project; or write .env yourself
npm start              # http://localhost:3000
```

From the Android emulator, use `http://10.0.2.2:3000/`.

| Variable              | Needed                                         |
| :-------------------- | :--------------------------------------------- |
| `TMDB_API_KEY`        | Required                                       |
| `AUTH_SIGNING_SECRET` | For sign-in; use a long random value           |
| `AUTH_REDIRECT_URL`   | Optional; defaults to `cinestream://auth/tmdb` |

Put them in `.env`, not `.env.local`, which the local dev server may not load. Never commit `.env`.

## Tests

```bash
npm run typecheck
npm test
```

Neither needs the network or an API key. CI runs both on pull requests.

## Code layout

- `api/`: one handler per endpoint
- `src/usecases`: the steps behind each endpoint
- `src/data/tmdb`: TMDB client, repositories and response types
- `src/screens`: pure functions that turn data into screens
- `src/sdui`: SDUI component types and builders (the JSON contract)
- `src/playback`: playback contract types, stream registry, validation, policy and test modes
- `src/http`: request checks, logging and error responses
- `src/errors`: error codes and messages
- `src/config`: TMDB settings and environment variables
- `src/logging`: logger that redacts credentials, and missing-image warnings
- `public/`: the status page

Only handlers go in `api/`, because Vercel deploys every file there as a function.

## Releases

Work goes to `develop` through pull requests. `main` is production and deploys on every merge. Versions follow [CHANGELOG.md](CHANGELOG.md).

By [Ammar Al Ghifary](https://github.com/AmmarAlGhifary)
