import { Pool, type PoolClient, type QueryResultRow } from "@neondatabase/serverless";
import { ApiError } from "@/lib/server/api";

let pool: Pool | null = null;
let poolUrl: string | null = null;

/** DATABASE_URL is required for Neon-backed pilot flows. Never log the value. */
export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new ApiError("pilot_unavailable", 503);
  return url;
}

export function neonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function getPool(): Pool {
  const url = requireDatabaseUrl();
  if (!pool || poolUrl !== url) {
    pool = new Pool({ connectionString: url });
    poolUrl = url;
  }
  return pool;
}

function wrapDbError(error: unknown): never {
  if (error instanceof ApiError) throw error;
  console.error("neon query failed");
  throw new ApiError("pilot_unavailable", 503);
}

export async function neonQuery<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  try {
    const result = await getPool().query<T>(text, params);
    return result.rows;
  } catch (error) {
    wrapDbError(error);
  }
}

export async function neonOne<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await neonQuery<T>(text, params);
  return rows[0] ?? null;
}

export async function withNeonTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  let client: PoolClient;
  try {
    client = await getPool().connect();
  } catch (error) {
    wrapDbError(error);
  }
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore rollback failure */
    }
    wrapDbError(error);
  } finally {
    client.release();
  }
}
