import { NextResponse } from "next/server";
import {
  rateLimitIdentity,
  readJsonBodyLimited,
  requireCursorIdentity,
  requireProductionIdentity,
} from "@/lib/cursor-api-auth";
import { APP_SCHEMA, databaseDiagnostics } from "@/lib/db";
import { insertReclamante } from "@/lib/ingest";
import type { Answers, FormSource } from "@/lib/form-types";

export const runtime = "nodejs";

/** ~64 KiB — intake answers should stay well under this. */
const MAX_POST_BYTES = 64 * 1024;

/** Cap intake spam from a single Cursor viewer. */
const POST_RATE = { key: "reclamante-post", limit: 20, windowMs: 60_000 };

export async function POST(request: Request) {
  const identity = await requireProductionIdentity(request);
  if (identity instanceof Response) return identity;

  const limited = rateLimitIdentity(identity, POST_RATE);
  if (limited) return limited;

  const parsed = await readJsonBodyLimited<{
    form_source?: FormSource;
    answers?: Answers;
    early_exit?: boolean;
  }>(request, MAX_POST_BYTES);
  if (!parsed.ok) return parsed.response;

  try {
    const body = parsed.body;
    const source = body.form_source;
    if (source !== "trabalhista" && source !== "gestante") {
      return NextResponse.json({ error: "form_source inválido" }, { status: 400 });
    }

    const result = await insertReclamante(
      body.answers ?? {},
      source,
      Boolean(body.early_exit),
    );

    return NextResponse.json({
      ok: true,
      id: result.id,
      mode: result.mode,
      schema: APP_SCHEMA,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gravar";
    const safe =
      /password|connection string|SASL|authentication/i.test(message) &&
      !/source=|host=/i.test(message)
        ? "Falha ao conectar ou gravar no banco. Verifique LUSEAN_URL (e sslmode)."
        : message;
    return NextResponse.json({ error: safe }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const identity = await requireCursorIdentity(request);
  if (identity instanceof Response) return identity;

  const diag = databaseDiagnostics();
  return NextResponse.json(
    {
      ok: true,
      database: diag.mode === "postgres" ? "configured" : "pglite_fallback",
      schema: APP_SCHEMA,
      table: `${APP_SCHEMA}.reclamante`,
      source: diag.source,
      host: diag.host,
      luseanSet: diag.luseanSet,
      platformDatabaseBlocked: diag.platformDatabaseBlocked,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
