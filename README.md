# Report Management Service

## Description

**Report Management** microservice of Setrya (Sentrya), built with [NestJS](https://github.com/nestjs/nest), PostgreSQL and TypeORM. It generates and delivers installation, maintenance and home history (humidity and temperature) reports as PDF or CSV.

- Production base URL: `https://setrya-reportmanagement-service.onrender.com`
- API prefix: `/api/v1` (for example `/api/v1/reports` and `/api/v1/health`)
- Swagger UI: `/api/docs` (production: `https://setrya-reportmanagement-service.onrender.com/api/docs`)

### Identifiers

- `spaceId` accepts any non-empty string of up to 64 characters, not only UUIDs, because IoT Monitoring uses ids such as `"1"`. It is stored as `varchar` in `reports.space_id`, and the `spaceId` filter of the list endpoint accepts the same values.
- `requesterId` is a string too (stored as `varchar` in `reports.requester_id`). It is taken from the `sub` claim of the JWT, which IAM sets to the user's email.

### Error behaviour

| Status | When |
| --- | --- |
| `400` | The request body or query fails validation (for example an empty or over-long `spaceId`). |
| `401` | The `Authorization` header is missing, or the token is invalid or expired. |
| `409` | Downloading a report that is not `READY`. |
| `502` | IoT Monitoring is unavailable or rejected the request while generating a report. |

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

### End-to-end tests

The e2e tests start the real app against a real PostgreSQL and exercise the report flow over HTTP (create, get, list, generate, download). Start the database first:

```bash
$ docker compose up -d postgres
$ npm run test:e2e
```

- They use a separate database, `report_management_test` (override with `E2E_DB_NAME`), on the same server configured in `.env`. It is created if missing and migrated with the existing migrations before the tests run.
- The `reports` table is truncated between tests, and the files the tests generate under `storage/reports` are removed.
- They always use the mock data provider (`DATA_PROVIDER=mock`), regardless of `.env`, so they never call other services or the network.

## Authentication

Every route under `/api/v1` requires a `Authorization: Bearer <jwt>` header, except `GET /api/v1/health` and the Swagger UI (`/api/docs`). Tokens are issued by the IAM service and signed with a secret shared with this service; this service never issues tokens.

- Only `HS256`, `HS384` and `HS512` are accepted (`none` and anything else is rejected).
- The signature, `exp` (required) and `nbf` (if present) are checked, and `sub` must be a non-empty string. `sub` is the authenticated user id.
- A missing or invalid token gets `401` with a JSON error body.
- `POST /api/v1/reports` takes the report's `requesterId` from the token's `sub`; it is not part of the request body. IAM sets `sub` to the user's email, so `requesterId` is a free-form string (stored as `varchar`), not a UUID.
- For `HOME_HISTORY` reports, the caller's `Authorization` header is forwarded to IoT Monitoring. It is passed through the request and never stored.

| Variable | Description |
| --- | --- |
| `JWT_SECRET` | Must be the same secret IAM uses to sign tokens (`HS256`, `HS384` and `HS512` are accepted). **Required**: the app refuses to start without it unless `AUTH_DISABLED=true`. Treated as raw text. |
| `JWT_SECRET_BASE64` | Set to `true` to Base64-decode `JWT_SECRET` before use (IAM's exact encoding is not confirmed). Default `false`. |
| `AUTH_DISABLED` | Set to `true` to skip authentication. Default `false`. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed origins (`*` allows any). Empty disables CORS. Allowed headers: `Authorization`, `Content-Type`. |

> **Warning:** `AUTH_DISABLED=true` is for local development only. It turns authentication off completely: anyone can call the API, and the requester is read from a non-empty string `requesterId` field in the create-report body (any string, not necessarily a UUID). It must **never** be `true` in a deployment. The app logs a warning at startup when it is on.

In Swagger (`/api/docs`), use the **Authorize** button and paste the token.

## IoT Monitoring integration

`HOME_HISTORY` reports read their data from IoT Monitoring (`GET /api/v1/spaces/{spaceId}/readings`) when `DATA_PROVIDER=http`, which is the production setting. `INSTALLATION` and `MAINTENANCE` reports still use mock data, whatever the value of `DATA_PROVIDER`.

| Variable | Description |
| --- | --- |
| `DATA_PROVIDER` | `mock` (default) or `http` to read from IoT Monitoring. Production uses `http`. |
| `IOT_MONITORING_URL` | Base URL of IoT Monitoring. |
| `IOT_MONITORING_TIMEOUT_MS` | Timeout in milliseconds for each call to IoT Monitoring. Default `30000`. Keep it generous when the upstream runs on a free tier that sleeps. |

If the call fails (timeout, network error, or a non-2xx answer such as a rejected token), `POST /api/v1/reports/:id/generate` returns `502 Bad Gateway` with the message `IoT Monitoring service is unavailable or rejected the request` and, when IoT Monitoring answered, an `upstreamStatus` field. The report is marked `FAILED`. The cause is logged (space id, upstream status, error code such as `ECONNABORTED` or `ENOTFOUND`, and the upstream message); the `Authorization` header is never logged.

## Run with Docker

Builds the service image and starts it alongside PostgreSQL, running migrations automatically on startup.

```bash
$ cp .env.example .env
$ docker compose up --build
```

The API is then available at `http://localhost:3000/api/v1`, and `http://localhost:3000/api/v1/health` should respond with `{"status":"ok"}`.

To stop the stack:

```bash
$ docker compose down
```

To also remove the database and generated reports volumes:

```bash
$ docker compose down -v
```

## Database SSL

The PostgreSQL connection is unencrypted by default. Set `DB_SSL=true` to enable SSL for both the application and the migrations (`src/data-source.ts`). Certificate validation is disabled (`rejectUnauthorized: false`) so managed providers that use their own certificates work. `DB_SSL` defaults to `false`, and the bundled `docker compose` PostgreSQL does not need it.

## Deployment

Production runs on [Render](https://render.com) as a Docker web service, using the `Dockerfile` in this repository, with a managed PostgreSQL database on [Aiven](https://aiven.io). Migrations run automatically on startup.

- Base URL: `https://setrya-reportmanagement-service.onrender.com`
- API: `/api/v1`, Swagger UI: `/api/docs`, health check: `/api/v1/health`

Set these environment variables in the Render service (never commit real values; `.env.example` only holds placeholders):

| Variable | Production value |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Connection details of the Aiven PostgreSQL service. |
| `DB_SSL` | `true` (Aiven requires SSL). |
| `JWT_SECRET` | The same secret the IAM service uses to sign tokens. Set it in the Render dashboard only. |
| `AUTH_DISABLED` | `false` (or unset). |
| `DATA_PROVIDER` | `http` |
| `IOT_MONITORING_URL` | Base URL of the deployed IoT Monitoring service. |
| `IOT_MONITORING_TIMEOUT_MS` | Timeout for IoT Monitoring calls, default `30000`. |
| `CORS_ALLOWED_ORIGINS` | Origin(s) of the frontend. |

### Limitations on the Render free tier

- The filesystem is ephemeral. Generated report files (stored under `storage/reports`) are lost whenever the service restarts or is redeployed, while the `reports` rows in PostgreSQL remain. Reports already marked `READY` may therefore have no file to download, so generate them again after a restart.
- The service sleeps after 15 minutes of inactivity, so the first request after that can take a while to answer while it wakes up.
