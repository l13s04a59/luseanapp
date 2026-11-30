import { NextResponse } from "next/server";
import { requireCursorIdentity } from "@/lib/cursor-api-auth";
import { APP_SCHEMA, databaseDiagnostics, sql } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Desenvolvimento: abre a conexão (LUSEAN_URL) e aplica migrations pendentes
 * via ensureExternalMigrations — sem gravar formulário.
 * Exige identidade Cursor (app privado/team). Resposta só com host/schema/status.
 */
export async function GET(request: Request) {
  const identity = await requireCursorIdentity(request);
  if (identity instanceof Response) return identity;

  const diag = databaseDiagnostics();

  try {
    await sql(`select 1`);

    let migrationsApplied: number | null = null;
    try {
      const rows = await sql<{ count: string | number }>(
        `select count(*)::int as count from sfragaadv.schema_migrations`,
      );
      migrationsApplied = Number(rows[0]?.count ?? 0);
    } catch {
      migrationsApplied = null;
    }

    return NextResponse.json(
      {
        ok: true,
        database: diag.mode === "postgres" ? "configured" : "pglite_fallback",
        schema: APP_SCHEMA,
        host: diag.host,
        source: diag.source,
        luseanSet: diag.luseanSet,
        migrationsApplied,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha no ping do banco";
    const safe =
      /password|connection string|SASL|authentication/i.test(message) &&
      !/source=|host=/i.test(message)
        ? "Falha ao conectar no banco. Verifique LUSEAN_URL (e sslmode)."
        : message;

    return NextResponse.json(
      {
        ok: false,
        error: safe,
        database: diag.mode === "postgres" ? "configured" : "pglite_fallback",
        schema: APP_SCHEMA,
        host: diag.host,
        source: diag.source,
        luseanSet: diag.luseanSet,
      },
      { status: 500, headers: { "cache-control": "private, no-store" } },
    );
  }
}
