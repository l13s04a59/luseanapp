import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { lookupConta } from "@/lib/casarotaria-conta";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 8 * 1024;

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lookup de contas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    by?: "nome" | "id";
    q?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const by = parsed.body.by === "id" ? "id" : "nome";
  try {
    const result = await withPortalSchema("casarotaria", () =>
      lookupConta({ by, q: parsed.body.q ?? "" }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de conta.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}
