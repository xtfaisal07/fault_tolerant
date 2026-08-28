# Fault-Tolerant Data Processing System

A data ingestion and processing service for clients that don't follow a strict
schema, change formats without notice, resend events, and fail mid-request.
Normalizes unreliable input into a canonical format, guarantees no event is
ever double-counted, survives a database write failing partway through a
request, and exposes an aggregation API and dashboard on top.

Built with Next.js (App Router) + TypeScript + Postgres (via Neon's serverless
driver). No Docker, no microservices, no auth — one deployable app, per the
brief's own constraints.

## How it works

```
POST /api/events
  1. Log the raw request verbatim to raw_events (audit trail, always succeeds first)
  2. normalize()   — map whatever field names/types/formats showed up to a canonical shape
  3. validate()    — decide accept/reject based on what normalize() could determine
  4. fingerprint() — compute a dedup key (explicit id if the client sent one, else a content hash)
  5. INSERT ... ON CONFLICT (fingerprint) DO NOTHING  — atomic, idempotent write
```

`raw_events` (audit log), `events` (canonical/deduplicated), and
`rejected_events` (failed validation) are three separate tables with three
separate jobs. `GET /api/aggregate` only ever reads from `events` — ingestion
and aggregation share no code path, so a future change to one can't silently
change what the other means.

## The four questions

### What assumptions did I make?

- **Envelope shape.** The brief's example (`{ "source": "client_A", "payload": {...} }`)
  is treated as the standard envelope; a client identifier at the top level,
  fields inside `payload`. If a client sends a flat body instead, the system
  falls back to reading the whole body as the fields object — see
  `getPayloadShape()` in `src/lib/normalize.ts`.
- **Field identity without an ID.** With no guaranteed unique event ID, "the
  same event" is defined as *same client + same metric + same amount + same
  timestamp, to the nearest second* (a SHA-256 hash of those four things — see
  `src/lib/fingerprint.ts`). This is a real trade-off, not a clean answer: two
  genuinely distinct events from one client with identical values in the same
  second would be wrongly merged. If a client *does* send something
  id-shaped (`event_id`, `id`, `idempotency_key`, `uuid`), that's used instead
  and namespaced by client so two clients can't collide.
- **Ambiguous dates.** `MM/DD/YYYY` is assumed over `DD/MM/YYYY` for slash
  dates with an unclear order. A real system would make this a per-client
  setting once actually observed rather than a global guess.
- **Unparseable timestamp.** Defaults to ingestion time rather than rejecting
  the event outright, on the assumption that a late/lossy metric is still more
  useful than no metric at all — recorded as a normalization issue either way,
  and rejectable via `NORMALIZATION_STRICTNESS=strict` if that assumption is
  wrong for a given deployment.
- **"Duplicate" is a success, not an error.** A retry that lands on an
  existing fingerprint returns `200 duplicate`, not an error status — from the
  client's point of view, its data *is* recorded; it just isn't recorded
  twice.

### How does the system prevent double counting?

A unique constraint on `events.fingerprint`, combined with
`INSERT ... ON CONFLICT (fingerprint) DO NOTHING RETURNING *`, in a single
statement. That's the entire mechanism.

The reason it's a single atomic statement rather than "check if it exists,
then insert if not" is that the latter has a race condition: two retries
arriving close together could both pass the check before either has inserted.
Pushing the uniqueness guarantee into the database, as one indivisible
operation, closes that gap entirely — it's correct under concurrent retries,
not just sequential ones.

### What happens if the database fails mid-request?

Nothing is lost, and nothing is double-processed:

1. The raw request was already logged to `raw_events` in its own write,
   before normalization even ran — so there's a permanent record of the
   request regardless of what happens next.
2. If the failure happens after validation but before the `events` write
   commits (the exact scenario in the brief — reproduced deliberately via the
   "simulate failure" toggle in the UI, injected at exactly that point), no
   row exists in `events` yet.
3. The client retries with the same payload. It normalizes to the same
   canonical event, hashes to the same fingerprint, and the atomic insert
   either creates the row (first real success) or hits the unique constraint
   (already succeeded on a prior attempt) — either way, exactly one row,
   regardless of how many times the retry happens.

The `raw_events.outcome` column (`received → processed / duplicate / rejected
/ failed`) makes this whole sequence inspectable after the fact — that's what
the "Ingestion ledger" panel in the UI is showing live.

### What would break first at scale?

Roughly in order:

1. **Synchronous ingestion latency.** Every `POST /api/events` does an audit
   log write, then a second write, in sequence, in the request path. Under
   load, DB latency directly becomes API latency with no buffer — the first
   real fix is a queue (e.g. SQS/Kafka) in front of ingestion so the API can
   ack fast and process asynchronously. That's a real architectural change,
   which is exactly why the brief rules it out for this exercise.
2. **Unbounded aggregation queries.** `GET /api/aggregate` does a live
   `SUM`/`GROUP BY` over the full `events` table on every request. Fine at
   thousands of rows, degrades steadily past millions. The fix is
   pre-aggregated rollups (a `daily_totals` table updated incrementally, or a
   materialized view refreshed on a schedule) — deliberately not built here,
   since the brief asks for aggregation to stay "designed for future
   extensibility," not implemented at scale on day one.
3. **Hot fingerprint contention.** A single client retrying the same event
   very rapidly serializes on the same unique-index row. Not a problem at
   normal retry rates; would be the first lock-contention symptom under a
   pathological retry storm from one client.
4. **`raw_events` growth.** It's append-only and never pruned. Fine
   indefinitely for reads-by-recency (there's an index on `received_at`), but
   unbounded storage growth is a real operational concern a production system
   would need a retention policy for.

## Project structure

```
src/
  app/
    api/events/route.ts      ingest (POST) + list (GET)
    api/aggregate/route.ts   aggregation (GET)
    page.tsx, layout.tsx
  lib/
    config.ts       field-alias map + strictness setting (the "no hardcoded
                     per-client logic" and "how configurable is it" answers)
    normalize.ts     raw payload -> canonical draft
    validate.ts      canonical draft -> accept/reject
    fingerprint.ts   dedup key computation
    db.ts            Neon client
  components/        dashboard UI
db/schema.sql         run once against your database
tests/                 vitest unit tests for normalize + fingerprint
```

## Local development

Requires Node.js 20+.

1. **Get a Postgres database.** The fastest path is a free
   [Neon](https://neon.tech) project (this is also what Vercel's own Postgres
   integration uses under the hood) — takes about a minute, no local Postgres
   install needed. Copy the **pooled** connection string (the one with
   `-pooler` in the hostname).
2. **Apply the schema.** Open your Neon project's SQL editor in the browser,
   paste in the contents of `db/schema.sql`, and run it. (Or, if you have
   `psql` installed: `psql "$DATABASE_URL" -f db/schema.sql`.)
3. **Configure the app.**
   ```bash
   cp .env.example .env.local
   # edit .env.local and paste in your DATABASE_URL
   ```
4. **Install and run.**
   ```bash
   npm install
   npm run dev
   ```
   Open http://localhost:3000, use one of the sample payload buttons, and
   submit an event.
5. **Run the tests** (optional): `npm test`

## Deploying (GitHub → Vercel)

Written for VS Code on macOS, assuming you already have the project unzipped
locally and working via `npm run dev`.

1. **Push to GitHub.**
   - Easiest: open the project folder in VS Code, click the **Source Control**
     icon in the left sidebar, click **Publish to GitHub**, and follow the
     prompt (choose public or private). VS Code creates the repo and pushes
     for you.
   - Or via terminal:
     ```bash
     cd fault-tolerant-pipeline
     git init
     git add .
     git commit -m "Initial commit"
     git branch -M main
     git remote add origin https://github.com/<your-username>/<repo-name>.git
     git push -u origin main
     ```
2. **Import into Vercel.**
   - Go to [vercel.com](https://vercel.com) → **Add New** → **Project**.
   - Select the GitHub repo you just pushed. Vercel auto-detects Next.js —
     you don't need to change any build settings.
3. **Add your database connection.** Before clicking Deploy, expand
   **Environment Variables** and add:
   - `DATABASE_URL` = your Neon pooled connection string
   - `NORMALIZATION_STRICTNESS` = `lenient` (optional — this is the default)
4. **Deploy.** Vercel builds and gives you a `https://<project>.vercel.app`
   URL. Open it and confirm you can submit an event and see it show up.
5. **Every future `git push` to `main`** triggers a new deployment
   automatically — that's the whole point of the GitHub integration.

If you'd rather use Vercel's own database Marketplace flow instead of a
standalone Neon account (functionally equivalent — Vercel's Postgres offering
*is* Neon now), it's under **Storage** → **Marketplace Database Providers**
→ **Neon** in your Vercel project, and it injects `DATABASE_URL`
automatically instead of you pasting it in by hand.

## API reference

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/events` | Ingest one raw event. Body is the client's raw JSON, plus an optional `simulateFailure: true` to test the failure path. |
| `GET` | `/api/events?status=processed\|rejected\|raw&limit=n` | List events by outcome. Defaults to `processed`. |
| `GET` | `/api/aggregate?client=&from=&to=` | Totals and counts, overall and broken down by client and by metric. All filters optional. |
