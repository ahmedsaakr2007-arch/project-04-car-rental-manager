# Deploying this demo

Runs on Vercel Hobby (free, no card) as project **drivo**, public URL
https://drivo-murex.vercel.app/ . Vercel serves one Python function, and the
rewrite below sends every request to it.

The app's own code is unchanged. Everything host-specific lives beside it:

- `api/index.py` - a WSGI wrapper. It builds the app's own route table and
  dispatches `/api/*` to it exactly like `ui/server.py` does, serves the files in
  `web/` for everything else, and injects the demo bar into `index.html`. The
  database path comes from the `APP_DB` environment variable (default
  `/tmp/drivo.db`), and the wrapper copies the pre-built `seed.db` to that path on
  first use instead of seeding inside the request.
- `seed.db` - the database the app's own seeder produced, built once at deploy
  time. Seeding inside the first request cost about 33 seconds on a cold
  instance; copying the file takes about 0.3 seconds.
- `vercel.json` - the rewrite, and it is the part that bites:

```json
{
  "functions": { "api/index.py": { "maxDuration": 30 } },
  "rewrites": [ { "source": "/(.*)", "destination": "/api/index?__p=/$1" } ]
}
```

**The original path must travel in the query string.** Vercel sets `PATH_INFO` to
the function path (`/api/index`), not to what the visitor asked for. A wrapper that
dispatches on `PATH_INFO` answers `{"error": "Unknown action"}` to every request,
including `/theme.css` and `/`, so the site looks blank. `api/index.py` therefore
reads `__p` first (and `X-Original-Path` / `X-Forwarded-Uri` / `REQUEST_URI` as
fallbacks) and dispatches on that.

## Build and deploy

The deploy folder is a copy of this repository with the wrapper and the pre-built
database added:

```sh
python3 build.py drivo            # copies the repo, writes api/index.py + vercel.json, runs data/seed.py -> seed.db
cd deploy/drivo
npx vercel@latest deploy --prod --yes --token "$VERCEL_TOKEN"
```

Check `.vercel/project.json` before deploying. `vercel link --project drivo` can
attach the folder to a different project of a similar name; the project id for
this demo is `prj_ZdkEEgYNRQlVQx3XsHAR6fENrTde`. If the public URL still serves an
older build after a deploy, point the alias at the new deployment:

```sh
npx vercel@latest alias set <deployment-url> drivo-murex.vercel.app
```

## What the host changes about behaviour

Vercel runs several instances of the function, each with its own `/tmp`, so state
can change between two requests of the same visit: a booking written by one
request may not be visible to the next. The demo bar on every page says the data
is made up and can reset. Nothing in the app tries to keep state across requests.

## Live builds

Each production deploy is recorded here so the repo and the live site can be
reconciled later even when the two move minutes apart.

| Live URL | Vercel deployment | Built from |
| --- | --- | --- |
| https://drivo-murex.vercel.app/ | drivo-j39zz2ss3-ahmed-sakr1.vercel.app | commit deecfa2 (theme.css) plus the pill-label line and the cash/deposit labels; the working tree that produced this build is the one committed as "Drivo: specs read as words, cash deposit labels, phone header pill fits" and "Refactor SD.spec and update UI elements" |
