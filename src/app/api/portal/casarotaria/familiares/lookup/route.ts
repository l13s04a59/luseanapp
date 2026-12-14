import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { lookupFamiliar } from "@/lib/casarotaria-familiar";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 8 * 1024;

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lookup de familiares",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    associado_id?: unknown;
    tipo?: unknown;
    ordem?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await withPortalSchema("casarotaria", () =>
      lookupFamiliar({
        associado_id: parsed.body.associado_id,
        tipo: parsed.body.tipo,
        ordem: parsed.body.ordem,
      }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de familiar.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}
