import { neon } from "@neondatabase/serverless";

// The neon() driver talks to Postgres over HTTP rather than a persistent TCP
// connection, which is what makes it safe to call from serverless functions:
// there's no connection pool to exhaust across cold starts and concurrent
// invocations, unlike a traditional `pg.Pool` in the same environment.
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and add a Postgres connection string (a free Neon project works well) before running the app."
  );
}

export const sql = neon(process.env.DATABASE_URL);
